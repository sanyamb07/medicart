package photo

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"strconv"
	"sync/atomic"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/storage"
)

func TestSource(t *testing.T) {
	for key, want := range map[string]string{
		"products/IMP-0486/celeheal-200mg-395c9086-800.webp":     "products/IMP-0486/celeheal-200mg-395c9086.webp",
		"products/IMP-0486/celeheal-200mg-395c9086-400-800.webp": "",
		"products/IMP-0486/x-original-800.webp":                  "",
		"products/IMP-0486/celeheal-200mg-395c9086.webp":         "",
		"products/IMP-0486/celeheal-200mg-395c9086-400.webp":     "",
		"private/photo-originals/IMP-0486/abc-800.webp":          "",
		"products/IMP-0486/../../private/x-800.webp":             "",
		"products/IMP-486/x-800.webp":                            "",
	} {
		if got := Source(key); got != want {
			t.Errorf("Source(%q) = %q, want %q", key, got, want)
		}
	}
}

func newStore(t *testing.T) *storage.Local {
	t.Helper()
	s, err := storage.NewLocal(t.TempDir(), "http://api.test", []byte("test-secret-test-secret-test-secret"))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func put(t *testing.T, s *storage.Local, key, body string) {
	t.Helper()
	if _, err := s.Put(context.Background(), storage.PutInput{Key: key, ContentType: "image/webp", Visibility: storage.Public, Body: bytes.NewReader([]byte(body)), Size: int64(len(body))}); err != nil {
		t.Fatal(err)
	}
}

func TestEnsureMakesOnceAndOnlyFromADisplayPhoto(t *testing.T) {
	s := newStore(t)
	v := NewMidVariants(s)
	var calls atomic.Int32
	v.resize = func(_ context.Context, src []byte) ([]byte, error) {
		calls.Add(1)
		return append([]byte("mid:"), src...), nil
	}
	ctx := context.Background()

	if err := v.Ensure(ctx, "products/IMP-0001/a-800.webp"); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("no display photo: got %v", err)
	}
	put(t, s, "products/IMP-0001/a.webp", "big")
	for range 3 {
		if err := v.Ensure(ctx, "products/IMP-0001/a-800.webp"); err != nil {
			t.Fatal(err)
		}
	}
	rc, obj, err := s.Get(ctx, "products/IMP-0001/a-800.webp")
	if err != nil {
		t.Fatal(err)
	}
	defer rc.Close()
	if obj.ContentType != "image/webp" || obj.Visibility != storage.Public || calls.Load() != 1 {
		t.Fatalf("type %s, visibility %v, resized %d times", obj.ContentType, obj.Visibility, calls.Load())
	}
	// The display photo itself is left as it was.
	rc2, o2, _ := s.Get(ctx, "products/IMP-0001/a.webp")
	rc2.Close()
	if o2.Size != 3 {
		t.Fatalf("display photo changed: %d bytes", o2.Size)
	}
}

func TestEnsureFailureStoresNothing(t *testing.T) {
	s := newStore(t)
	v := NewMidVariants(s)
	v.resize = func(context.Context, []byte) ([]byte, error) { return nil, errors.New("broken") }
	put(t, s, "products/IMP-0001/a.webp", "big")
	if err := v.Ensure(context.Background(), "products/IMP-0001/a-800.webp"); err == nil {
		t.Fatal("want error")
	}
	if _, _, err := s.Get(context.Background(), "products/IMP-0001/a-800.webp"); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("a failed resize left a file: %v", err)
	}
}

// Runs where vips is installed (the API image): a real photo, never enlarged.
func TestResizeMidWithVips(t *testing.T) {
	if _, err := exec.LookPath("vips"); err != nil {
		t.Skip("vips not installed")
	}
	for _, w := range []int{1200, 600} {
		dir := t.TempDir()
		src := dir + "/in.webp"
		if b, err := exec.Command("vips", "black", src, itoa(w), itoa(w)).CombinedOutput(); err != nil {
			t.Fatalf("%v %s", err, b)
		}
		in, _ := readFile(src)
		out, err := resizeMid(context.Background(), in)
		if err != nil {
			t.Fatal(err)
		}
		dst := dir + "/out.webp"
		_ = writeFile(dst, out)
		got, _ := exec.Command("vipsheader", "-f", "width", dst).Output()
		want := min(w, MidSize)
		if string(bytes.TrimSpace(got)) != itoa(want) {
			t.Fatalf("from %d px: width %s, want %d", w, got, want)
		}
	}
}

func itoa(n int) string                  { return strconv.Itoa(n) }
func readFile(p string) ([]byte, error)  { return os.ReadFile(p) }
func writeFile(p string, b []byte) error { return os.WriteFile(p, b, 0o600) }
