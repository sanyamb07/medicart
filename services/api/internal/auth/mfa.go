package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/sanyam/medicart/services/api/internal/audit"
	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
)

// Staff MFA (TOTP). Flow:
//
//	password OK ─┬─ MFA enabled ─────────────► VERIFY challenge ─► code ─► session
//	             ├─ required, not enrolled ──► ENROLL challenge ─► setup + code ─► session
//	             └─ neither (development) ───► session (unchanged behaviour)
//
// A challenge token is single-use, expires in 5 minutes and allows 5 code
// attempts. No session exists until the second factor succeeds.

const (
	mfaIssuer          = "OneTrueDose"
	challengeTTL       = 5 * time.Minute
	challengeMaxTries  = 5
	recoveryCodeCount  = 8
	PurposeMFAVerify   = "VERIFY"
	PurposeMFAEnroll   = "ENROLL"
	auditMFAEnabled    = "auth.mfa_enabled"
	auditMFADisabled   = "auth.mfa_disabled"
	auditMFARecovery   = "auth.mfa_recovery_code_used"
	auditMFAFailedCode = "auth.mfa_code_rejected"
)

var errMFAUnavailable = httpx.ErrUnavailable.WithMessage("Two-step verification is not configured on this server.")

// ConfigureMFA enables TOTP support. key is the 32-byte AES key for secrets
// at rest; required makes MFA mandatory for every staff sign-in.
func (s *Service) ConfigureMFA(key []byte, required bool) error {
	sl, err := newSealer(key)
	if err != nil {
		return err
	}
	s.mfa = sl
	s.mfaRequired = required
	s.rec = audit.New(s.pool)
	return nil
}

func (s *Service) MFARequired() bool { return s.mfaRequired }

// LoginChallenge decides what happens after a correct staff password.
// It returns ("", "") when a session may be issued directly.
func (s *Service) LoginChallenge(ctx context.Context, userID string) (token, purpose string, err error) {
	if s.mfa == nil {
		if s.mfaRequired {
			return "", "", errMFAUnavailable
		}
		return "", "", nil
	}
	enabled, err := s.mfaEnabled(ctx, userID)
	if err != nil {
		return "", "", err
	}
	switch {
	case enabled:
		purpose = PurposeMFAVerify
	case s.mfaRequired:
		purpose = PurposeMFAEnroll
	default:
		return "", "", nil
	}
	token = idgen.Token()
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO mfa_challenges (token_hash, user_id, purpose, expires_at) VALUES ($1, $2, $3, $4)`,
		hashToken(token), userID, purpose, time.Now().Add(challengeTTL)); err != nil {
		return "", "", fmt.Errorf("create mfa challenge: %w", err)
	}
	return token, purpose, nil
}

func (s *Service) mfaEnabled(ctx context.Context, userID string) (bool, error) {
	var enabled bool
	err := s.pool.QueryRow(ctx, `SELECT enabled_at IS NOT NULL FROM staff_mfa WHERE user_id = $1`, userID).Scan(&enabled)
	if db.IsNoRows(err) {
		return false, nil
	}
	return enabled, err
}

var errBadChallenge = httpx.ErrUnauthorized.WithMessage("This sign-in step has expired. Please sign in again.")
var errBadCode = httpx.ErrUnauthorized.WithMessage("That code is not valid. Check your authenticator app and try again.")

// withChallenge locks a live challenge of the given purpose and runs fn. If
// fn reports the code was wrong, the failed attempt is still recorded (the
// transaction commits) before errBadCode is returned. consume marks the
// challenge used when fn succeeds.
func (s *Service) withChallenge(ctx context.Context, token, purpose string, consume bool,
	fn func(q db.Querier, userID string) (ok bool, err error)) (string, error) {
	var userID string
	var ok bool
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		var p string
		var attempts int
		var expires time.Time
		var used *time.Time
		err := q.QueryRow(ctx, `SELECT user_id::text, purpose, attempts, expires_at, used_at
			FROM mfa_challenges WHERE token_hash = $1 FOR UPDATE`, hashToken(token)).
			Scan(&userID, &p, &attempts, &expires, &used)
		if db.IsNoRows(err) {
			return errBadChallenge
		}
		if err != nil {
			return err
		}
		if p != purpose || used != nil || time.Now().After(expires) || attempts >= challengeMaxTries {
			return errBadChallenge
		}
		ok, err = fn(q, userID)
		if err != nil {
			return err
		}
		if !ok {
			_, err = q.Exec(ctx, `UPDATE mfa_challenges SET attempts = attempts + 1 WHERE token_hash = $1`, hashToken(token))
			if err == nil {
				err = s.rec.RecordTx(ctx, q, audit.Entry{ActorID: &userID, Action: auditMFAFailedCode, EntityType: "user", EntityID: userID})
			}
			return err
		}
		if consume {
			_, err = q.Exec(ctx, `UPDATE mfa_challenges SET used_at = now() WHERE token_hash = $1`, hashToken(token))
		}
		return err
	})
	if err != nil {
		return "", err
	}
	if !ok {
		return "", errBadCode
	}
	return userID, nil
}

// VerifyLoginChallenge completes a VERIFY challenge with a TOTP code or a
// one-time recovery code.
func (s *Service) VerifyLoginChallenge(ctx context.Context, token, code string) (*User, error) {
	if s.mfa == nil {
		return nil, errMFAUnavailable
	}
	userID, err := s.withChallenge(ctx, token, PurposeMFAVerify, true, func(q db.Querier, userID string) (bool, error) {
		return s.checkCode(ctx, q, userID, code)
	})
	if err != nil {
		return nil, err
	}
	return s.loadUser(ctx, userID)
}

// checkCode verifies a TOTP code (advancing last_used_step) or consumes a
// recovery code. The staff_mfa row is locked for the duration.
func (s *Service) checkCode(ctx context.Context, q db.Querier, userID, code string) (bool, error) {
	var sealed []byte
	var last int64
	var recovery []string
	err := q.QueryRow(ctx, `SELECT secret_enc, last_used_step, recovery_code_hashes FROM staff_mfa
		WHERE user_id = $1 AND enabled_at IS NOT NULL FOR UPDATE`, userID).Scan(&sealed, &last, &recovery)
	if db.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	secret, err := s.mfa.open(sealed, []byte(userID))
	if err != nil {
		return false, fmt.Errorf("decrypt mfa secret: %w", err)
	}
	if step, ok := verifyTOTP(secret, code, time.Now(), last); ok {
		_, err := q.Exec(ctx, `UPDATE staff_mfa SET last_used_step = $2 WHERE user_id = $1`, userID, step)
		return err == nil, err
	}
	h := hashRecoveryCode(code)
	for i, rc := range recovery {
		if rc == h {
			rest := append(append([]string{}, recovery[:i]...), recovery[i+1:]...)
			if _, err := q.Exec(ctx, `UPDATE staff_mfa SET recovery_code_hashes = $2 WHERE user_id = $1`, userID, rest); err != nil {
				return false, err
			}
			return true, s.rec.RecordTx(ctx, q, audit.Entry{ActorID: &userID, Action: auditMFARecovery,
				EntityType: "user", EntityID: userID, Metadata: map[string]any{"remaining": len(rest)}})
		}
	}
	return false, nil
}

// Enrollment is the data an authenticator app needs.
type Enrollment struct {
	Secret     string `json:"secret"`
	OtpauthURI string `json:"otpauthUri"`
}

// StartEnrollment creates (or replaces) a pending secret. It refuses when MFA
// is already enabled: turning it off first is a separate, audited action.
func (s *Service) StartEnrollment(ctx context.Context, userID string) (*Enrollment, error) {
	if s.mfa == nil {
		return nil, errMFAUnavailable
	}
	if on, err := s.mfaEnabled(ctx, userID); err != nil {
		return nil, err
	} else if on {
		return nil, httpx.ErrConflict.WithMessage("Two-step verification is already on.")
	}
	secret, err := newTOTPSecret()
	if err != nil {
		return nil, err
	}
	sealed, err := s.mfa.seal(secret, []byte(userID))
	if err != nil {
		return nil, err
	}
	if _, err := s.pool.Exec(ctx, `
		INSERT INTO staff_mfa (user_id, secret_enc) VALUES ($1, $2)
		ON CONFLICT (user_id) DO UPDATE SET secret_enc = EXCLUDED.secret_enc, last_used_step = 0, recovery_code_hashes = '{}'
		WHERE staff_mfa.enabled_at IS NULL`, userID, sealed); err != nil {
		return nil, fmt.Errorf("store pending mfa: %w", err)
	}
	var account string
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(email, id::text) FROM users WHERE id = $1`, userID).Scan(&account)
	return &Enrollment{Secret: b32.EncodeToString(secret), OtpauthURI: otpauthURI(mfaIssuer, account, secret)}, nil
}

// finishEnrollment verifies the first code against the pending secret,
// enables MFA and returns fresh recovery codes (shown once).
func (s *Service) finishEnrollment(ctx context.Context, q db.Querier, userID, code string) (bool, []string, error) {
	var sealed []byte
	err := q.QueryRow(ctx, `SELECT secret_enc FROM staff_mfa WHERE user_id = $1 AND enabled_at IS NULL FOR UPDATE`, userID).Scan(&sealed)
	if db.IsNoRows(err) {
		return false, nil, httpx.ErrConflict.WithMessage("Start two-step setup first.")
	}
	if err != nil {
		return false, nil, err
	}
	secret, err := s.mfa.open(sealed, []byte(userID))
	if err != nil {
		return false, nil, fmt.Errorf("decrypt mfa secret: %w", err)
	}
	step, ok := verifyTOTP(secret, code, time.Now(), 0)
	if !ok {
		return false, nil, nil
	}
	codes, hashes, err := newRecoveryCodes()
	if err != nil {
		return false, nil, err
	}
	if _, err := q.Exec(ctx, `UPDATE staff_mfa SET enabled_at = now(), last_used_step = $2, recovery_code_hashes = $3 WHERE user_id = $1`,
		userID, step, hashes); err != nil {
		return false, nil, err
	}
	return true, codes, s.rec.RecordTx(ctx, q, audit.Entry{ActorID: &userID, Action: auditMFAEnabled, EntityType: "user", EntityID: userID})
}

// FinishEnrollment is the signed-in path (optional MFA in development).
func (s *Service) FinishEnrollment(ctx context.Context, userID, code string) ([]string, error) {
	if s.mfa == nil {
		return nil, errMFAUnavailable
	}
	var codes []string
	var ok bool
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		var err error
		ok, codes, err = s.finishEnrollment(ctx, q, userID, code)
		return err
	})
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, errBadCode
	}
	return codes, nil
}

// EnrollmentChallengeUser validates an ENROLL challenge without consuming it
// (setup is two calls: get the secret, then confirm a code).
func (s *Service) EnrollmentChallengeUser(ctx context.Context, token string) (string, error) {
	if s.mfa == nil {
		return "", errMFAUnavailable
	}
	return s.withChallenge(ctx, token, PurposeMFAEnroll, false, func(db.Querier, string) (bool, error) { return true, nil })
}

// FinishEnrollmentChallenge confirms setup during a required-MFA sign-in and
// consumes the challenge; the caller then issues the session.
func (s *Service) FinishEnrollmentChallenge(ctx context.Context, token, code string) (*User, []string, error) {
	if s.mfa == nil {
		return nil, nil, errMFAUnavailable
	}
	var codes []string
	userID, err := s.withChallenge(ctx, token, PurposeMFAEnroll, true, func(q db.Querier, userID string) (bool, error) {
		ok, c, err := s.finishEnrollment(ctx, q, userID, code)
		codes = c
		return ok, err
	})
	if err != nil {
		return nil, nil, err
	}
	u, err := s.loadUser(ctx, userID)
	return u, codes, err
}

// DisableMFA turns MFA off for a signed-in staff member after a valid code.
// Refused when MFA is mandatory.
func (s *Service) DisableMFA(ctx context.Context, userID, code string) error {
	if s.mfa == nil {
		return errMFAUnavailable
	}
	if s.mfaRequired {
		return httpx.ErrForbidden.WithMessage("Two-step verification is required for staff accounts and cannot be turned off.")
	}
	var ok bool
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		var err error
		if ok, err = s.checkCode(ctx, q, userID, code); err != nil || !ok {
			return err
		}
		if _, err := q.Exec(ctx, `DELETE FROM staff_mfa WHERE user_id = $1`, userID); err != nil {
			return err
		}
		return s.rec.RecordTx(ctx, q, audit.Entry{ActorID: &userID, Action: auditMFADisabled, EntityType: "user", EntityID: userID})
	})
	if err != nil {
		return err
	}
	if !ok {
		return errBadCode
	}
	return nil
}

// MFAStatus reports whether MFA is on for userID and whether it is mandatory.
func (s *Service) MFAStatus(ctx context.Context, userID string) (enabled, required, available bool, err error) {
	enabled, err = s.mfaEnabled(ctx, userID)
	return enabled, s.mfaRequired, s.mfa != nil, err
}

func newRecoveryCodes() (codes, hashes []string, err error) {
	for i := 0; i < recoveryCodeCount; i++ {
		b := make([]byte, 7)
		if _, err := io.ReadFull(rand.Reader, b); err != nil {
			return nil, nil, err
		}
		c := strings.ToLower(b32.EncodeToString(b))[:10]
		codes = append(codes, c[:5]+"-"+c[5:])
		hashes = append(hashes, hashRecoveryCode(c))
	}
	return codes, hashes, nil
}

func hashRecoveryCode(code string) string {
	norm := strings.ToLower(strings.NewReplacer("-", "", " ", "").Replace(strings.TrimSpace(code)))
	if len(norm) != 10 {
		return "invalid"
	}
	sum := sha256.Sum256([]byte("otd-recovery:" + norm))
	return hex.EncodeToString(sum[:])
}
