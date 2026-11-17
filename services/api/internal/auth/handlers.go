package auth

import (
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

type Handlers struct {
	svc          *Service
	cookieDomain string
	cookieSecure bool
}

func NewHandlers(svc *Service, cookieDomain string, cookieSecure bool) *Handlers {
	return &Handlers{svc: svc, cookieDomain: cookieDomain, cookieSecure: cookieSecure}
}

// Register mounts the credential-checking routes — login and OTP issuance —
// which must sit behind a strict per-IP rate limit to resist brute force.
func (h *Handlers) Register(r gin.IRouter) {
	r.POST("/staff/login", h.staffLogin)
	r.POST("/staff/login/mfa", h.staffLoginMFA)
	r.POST("/staff/login/mfa/enroll/start", h.staffEnrollStart)
	r.POST("/staff/login/mfa/enroll/finish", h.staffEnrollFinish)
	r.POST("/staff/logout", h.staffLogout)
	r.POST("/auth/otp/start", h.otpStart)
	r.POST("/auth/otp/verify", h.otpVerify)
	r.POST("/auth/logout", h.customerLogout)
}

// RegisterSessionReads mounts the "am I signed in" checks. These are cheap,
// idempotent reads fired on every page load (the header's useAuth hook calls
// /auth/me on every mount) — sharing a brute-force-grade rate limit with
// login would let ordinary browsing exhaust the budget before a real login
// attempt ever happens, so these are deliberately unthrottled here.
func (h *Handlers) RegisterSessionReads(r gin.IRouter) {
	r.GET("/staff/me", h.staffMe)
	r.GET("/auth/me", h.customerMe)
}

// ---------------------------------------------------------------- staff

type staffLoginReq struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

func (h *Handlers) staffLogin(c *gin.Context) {
	var req staffLoginReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	user, err := h.svc.LoginStaff(c.Request.Context(), req.Email, req.Password)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	// Password is correct. If a second factor is due, return a challenge
	// instead of a session (see mfa.go).
	token, purpose, err := h.svc.LoginChallenge(c.Request.Context(), user.ID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	if token != "" {
		httpx.OK(c, gin.H{
			"mfaRequired":           purpose == PurposeMFAVerify,
			"mfaEnrollmentRequired": purpose == PurposeMFAEnroll,
			"challengeToken":        token,
		})
		return
	}
	h.issueStaffSession(c, user)
}

func (h *Handlers) issueStaffSession(c *gin.Context, user *User) {
	sess, err := h.svc.CreateSession(c.Request.Context(), user.ID, c.Request.UserAgent(), c.ClientIP())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	maxAge := int(time.Until(sess.ExpiresAt).Seconds())
	SetSessionCookie(c, StaffCookieName, sess.Token, maxAge, h.cookieDomain, h.cookieSecure)
	httpx.OK(c, user)
}

type mfaChallengeReq struct {
	ChallengeToken string `json:"challengeToken" binding:"required"`
	Code           string `json:"code"`
}

// staffLoginMFA completes sign-in with an authenticator or recovery code.
func (h *Handlers) staffLoginMFA(c *gin.Context) {
	var req mfaChallengeReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	user, err := h.svc.VerifyLoginChallenge(c.Request.Context(), req.ChallengeToken, req.Code)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	h.issueStaffSession(c, user)
}

// staffEnrollStart returns the secret for a required-MFA first sign-in.
func (h *Handlers) staffEnrollStart(c *gin.Context) {
	var req mfaChallengeReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	userID, err := h.svc.EnrollmentChallengeUser(c.Request.Context(), req.ChallengeToken)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	e, err := h.svc.StartEnrollment(c.Request.Context(), userID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, e)
}

// staffEnrollFinish confirms the first code, enables MFA, and signs in. The
// recovery codes are returned exactly once.
func (h *Handlers) staffEnrollFinish(c *gin.Context) {
	var req mfaChallengeReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	user, codes, err := h.svc.FinishEnrollmentChallenge(c.Request.Context(), req.ChallengeToken, req.Code)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	sess, err := h.svc.CreateSession(c.Request.Context(), user.ID, c.Request.UserAgent(), c.ClientIP())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	SetSessionCookie(c, StaffCookieName, sess.Token, int(time.Until(sess.ExpiresAt).Seconds()), h.cookieDomain, h.cookieSecure)
	httpx.OK(c, gin.H{"user": user, "recoveryCodes": codes})
}

// RegisterStaffMFA mounts MFA management for a signed-in staff member; the
// group must already resolve the staff session and require auth.
func (h *Handlers) RegisterStaffMFA(r gin.IRouter) {
	r.GET("/mfa", h.mfaStatus)
	r.POST("/mfa/setup", h.mfaSetup)
	r.POST("/mfa/enable", h.mfaEnable)
	r.POST("/mfa/disable", h.mfaDisable)
}

type codeReq struct {
	Code string `json:"code" binding:"required"`
}

func (h *Handlers) mfaStatus(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	enabled, required, available, err := h.svc.MFAStatus(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"enabled": enabled, "required": required, "available": available})
}

func (h *Handlers) mfaSetup(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	e, err := h.svc.StartEnrollment(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, e)
}

func (h *Handlers) mfaEnable(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	var req codeReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	codes, err := h.svc.FinishEnrollment(c.Request.Context(), p.UserID, req.Code)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"recoveryCodes": codes})
}

func (h *Handlers) mfaDisable(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	var req codeReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	if err := h.svc.DisableMFA(c.Request.Context(), p.UserID, req.Code); err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.NoContent(c)
}

func (h *Handlers) staffLogout(c *gin.Context) {
	if token, err := c.Cookie(StaffCookieName); err == nil && token != "" {
		if p, _ := h.svc.Authenticate(c.Request.Context(), token); p != nil {
			_ = h.svc.RevokeSession(c.Request.Context(), p.SessionID)
		}
	}
	ClearSessionCookie(c, StaffCookieName, h.cookieDomain, h.cookieSecure)
	httpx.NoContent(c)
}

func (h *Handlers) staffMe(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	user, err := h.svc.GetUser(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, user)
}

// ---------------------------------------------------------------- customer

type otpStartReq struct {
	Mobile string `json:"mobile" binding:"required"`
}

func (h *Handlers) otpStart(c *gin.Context) {
	var req otpStartReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	res, err := h.svc.StartOTP(c.Request.Context(), req.Mobile)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, res)
}

type otpVerifyReq struct {
	Mobile string `json:"mobile" binding:"required"`
	Code   string `json:"code" binding:"required"`
}

func (h *Handlers) otpVerify(c *gin.Context) {
	var req otpVerifyReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	user, err := h.svc.VerifyOTP(c.Request.Context(), req.Mobile, req.Code)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	sess, err := h.svc.CreateSession(c.Request.Context(), user.ID, c.Request.UserAgent(), c.ClientIP())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	maxAge := int(time.Until(sess.ExpiresAt).Seconds())
	SetSessionCookie(c, CookieName, sess.Token, maxAge, h.cookieDomain, h.cookieSecure)
	httpx.OK(c, user)
}

func (h *Handlers) customerLogout(c *gin.Context) {
	if token, err := c.Cookie(CookieName); err == nil && token != "" {
		if p, _ := h.svc.Authenticate(c.Request.Context(), token); p != nil {
			_ = h.svc.RevokeSession(c.Request.Context(), p.SessionID)
		}
	}
	ClearSessionCookie(c, CookieName, h.cookieDomain, h.cookieSecure)
	httpx.NoContent(c)
}

func (h *Handlers) customerMe(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	user, err := h.svc.GetUser(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, user)
}
