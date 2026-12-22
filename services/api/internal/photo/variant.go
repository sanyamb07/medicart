package photo

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/sanyam/medicart/services/api/internal/storage"
)

// MidSize is the width of the copy that phones use for a product's main
// photo: sharp on a 2x screen without downloading the full display file.
const MidSize = 800

// Only "<stem>-800.webp" next to a product's display photo; never a copy of a
// copy (-400, -original) and never anything private.
var midKey = regexp.MustCompile(`^(products/IMP-\d{4}/[a-z0-9-]+)-800\.webp$`)
var notDisplay = regexp.MustCompile(`-(400|800|original)$`)

// MidVariants makes the 800 px copy of a product photo the first time it is
// asked for and stores it next to the display file. Nothing else changes:
// no database row, no existing file. Photos published later get theirs the
// same way, so there is no job to rerun.
type MidVariants struct {
	store  *storage.Local
	resize func(ctx context.Context, src []byte) ([]byte, error)
	slots  chan struct{}
	flight singleflight.Group
}

func NewMidVariants(store *storage.Local) *MidVariants {
	return &MidVariants{store: store, resize: resizeMid, slots: make(chan struct{}, 2)}
}

// Source returns the display photo a mid-size key is made from, or "".
func Source(key string) string {
	m := midKey.FindStringSubmatch(key)
	if m == nil || notDisplay.MatchString(m[1]) {
		return ""
	}
	return m[1] + ".webp"
}

// Ensure creates key if it is a missing mid-size copy whose display photo
// exists. It reports storage.ErrNotFound when there is nothing to make it from.
func (v *MidVariants) Ensure(ctx context.Context, key string) error {
	src := Source(key)
	if src == "" {
		return storage.ErrNotFound
	}
	_, err, _ := v.flight.Do(key, func() (any, error) {
		if rc, _, err := v.store.Get(ctx, key); err == nil { // made by a request just before
			rc.Close()
			return nil, nil
		}
		rc, _, err := v.store.Get(ctx, src)
		if err != nil {
			return nil, err
		}
		body, err := io.ReadAll(io.LimitReader(rc, 20<<20))
		rc.Close()
		if err != nil {
			return nil, err
		}
		select { // at most two resizes at a time on a small server
		case v.slots <- struct{}{}:
			defer func() { <-v.slots }()
		case <-ctx.Done():
			return nil, ctx.Err()
		}
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 20*time.Second)
		defer cancel()
		out, err := v.resize(ctx, body)
		if err != nil {
			return nil, err
		}
		if len(out) == 0 {
			return nil, errors.New("photo: empty resize")
		}
		_, err = v.store.Put(ctx, storage.PutInput{Key: key, ContentType: "image/webp", Visibility: storage.Public, Body: bytes.NewReader(out), Size: int64(len(out))})
		return nil, err
	})
	return err
}

func resizeMid(ctx context.Context, src []byte) ([]byte, error) {
	dir, err := os.MkdirTemp("", "photo-mid-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	in, out := filepath.Join(dir, "in.webp"), filepath.Join(dir, "out.webp")
	if err := os.WriteFile(in, src, 0o600); err != nil {
		return nil, err
	}
	// Same settings as the other copies (Optimise); never enlarged.
	if b, err := exec.CommandContext(ctx, "vips", "thumbnail", in, out+"[Q=85,strip]", fmt.Sprint(MidSize), "--size", "down").CombinedOutput(); err != nil {
		return nil, fmt.Errorf("vips: %v: %s", err, b)
	}
	return os.ReadFile(out)
}
