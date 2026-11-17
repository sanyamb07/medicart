package auth

import (
	"testing"
	"time"
)

// RFC 6238 Appendix B vectors (SHA-1 seed), truncated to 6 digits.
func TestTOTPMatchesRFC6238Vectors(t *testing.T) {
	secret := []byte("12345678901234567890")
	for ts, want := range map[int64]string{
		59: "287082", 1111111109: "081804", 1111111111: "050471",
		1234567890: "005924", 2000000000: "279037", 20000000000: "353130",
	} {
		if got := hotp(secret, uint64(ts/totpStep)); got != want {
			t.Errorf("t=%d: %s, want %s", ts, got, want)
		}
	}
}

func TestTOTPVerifyWindowAndReplay(t *testing.T) {
	secret := []byte("12345678901234567890")
	now := time.Unix(1111111109, 0)
	cur := now.Unix() / totpStep
	code := hotp(secret, uint64(cur))
	step, ok := verifyTOTP(secret, code, now, 0)
	if !ok || step != cur {
		t.Fatalf("current code rejected")
	}
	if _, ok := verifyTOTP(secret, code, now, step); ok {
		t.Fatal("replayed code accepted")
	}
	if _, ok := verifyTOTP(secret, hotp(secret, uint64(cur-1)), now, 0); !ok {
		t.Fatal("previous-step code (clock drift) rejected")
	}
	if _, ok := verifyTOTP(secret, hotp(secret, uint64(cur-2)), now, 0); ok {
		t.Fatal("code two steps old accepted")
	}
	for _, bad := range []string{"", "12345", "1234567", "abcdef"} {
		if _, ok := verifyTOTP(secret, bad, now, 0); ok {
			t.Errorf("%q accepted", bad)
		}
	}
}

func TestSealerBindsSecretToUser(t *testing.T) {
	s, err := newSealer(make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	sealed, err := s.seal([]byte("secret"), []byte("user-a"))
	if err != nil {
		t.Fatal(err)
	}
	if got, err := s.open(sealed, []byte("user-a")); err != nil || string(got) != "secret" {
		t.Fatalf("round trip: %q %v", got, err)
	}
	if _, err := s.open(sealed, []byte("user-b")); err == nil {
		t.Fatal("secret opened under another user id")
	}
	if _, err := newSealer(make([]byte, 16)); err == nil {
		t.Fatal("short key accepted")
	}
}

func TestRecoveryCodes(t *testing.T) {
	codes, hashes, err := newRecoveryCodes()
	if err != nil || len(codes) != recoveryCodeCount || len(hashes) != recoveryCodeCount {
		t.Fatalf("codes %v %v", codes, err)
	}
	seen := map[string]bool{}
	for i, c := range codes {
		if seen[c] || len(c) != 11 || c[5] != '-' {
			t.Errorf("bad or duplicate code %q", c)
		}
		seen[c] = true
		if hashRecoveryCode(c) != hashes[i] || hashRecoveryCode(" "+toUpper(c)+" ") != hashes[i] {
			t.Errorf("hash mismatch for %q", c)
		}
	}
}

func toUpper(s string) string {
	b := []byte(s)
	for i, c := range b {
		if c >= 'a' && c <= 'z' {
			b[i] = c - 32
		}
	}
	return string(b)
}
