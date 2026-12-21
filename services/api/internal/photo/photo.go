// Package photo prepares product photos: size check, WebP copies, a visual
// fingerprint for spotting duplicates, and descriptive file names. It never
// enlarges, retouches or generates anything.
package photo

import (
	"context"
	"fmt"
	"image/png"
	"math/bits"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/sanyam/medicart/services/api/internal/db"
)

// maxPixels stops a small file that unpacks into a huge picture.
const maxPixels = 80_000_000

var slugRe = regexp.MustCompile(`[^a-z0-9]+`)

// KeyStem is the storage name without extension: product name, view (when it
// is not the main front photo) and a hash, so a changed photo is a new file.
func KeyStem(sku, name, imageType, sha string) string {
	slug := strings.Trim(slugRe.ReplaceAllString(strings.ToLower(name), "-"), "-")
	if imageType != "" && imageType != "FRONT" {
		slug += "-" + strings.ToLower(imageType)
	}
	return fmt.Sprintf("products/%s/%s-%s", sku, slug, sha[:8])
}

// DHash is a 64-bit difference hash: the image is reduced to 9x8 grey
// pixels and each bit records whether a pixel is brighter than its right
// neighbour. Re-encoded, resized or lightly recompressed copies of the same
// picture land within a few bits of each other.
func DHash(ctx context.Context, src []byte) (string, error) {
	dir, err := os.MkdirTemp("", "catalog-hash-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(dir)
	in, out := filepath.Join(dir, "in"), filepath.Join(dir, "h.png")
	if err := os.WriteFile(in, src, 0o600); err != nil {
		return "", err
	}
	if b, err := exec.CommandContext(ctx, "vips", "thumbnail", in, out, "9", "--height", "8", "--size", "force").CombinedOutput(); err != nil {
		return "", fmt.Errorf("vips: %v: %s", err, b)
	}
	f, err := os.Open(out)
	if err != nil {
		return "", err
	}
	defer f.Close()
	img, err := png.Decode(f)
	if err != nil {
		return "", err
	}
	grey := func(x, y int) uint32 {
		r, g, b, _ := img.At(img.Bounds().Min.X+x, img.Bounds().Min.Y+y).RGBA()
		return (299*r + 587*g + 114*b) / 1000
	}
	var h uint64
	for y := 0; y < 8; y++ {
		for x := 0; x < 8; x++ {
			h <<= 1
			if grey(x, y) > grey(x+1, y) {
				h |= 1
			}
		}
	}
	return fmt.Sprintf("%016x", h), nil
}

// NearDuplicate returns another product whose image hash is within 4 bits of
// ph. Two different products sharing one picture means one mapping is wrong.
func NearDuplicate(ctx context.Context, pool db.Querier, ph, pid string) (string, int, error) {
	want, err := strconv.ParseUint(ph, 16, 64)
	if err != nil {
		return "", 0, err
	}
	rows, err := pool.Query(ctx, `
		SELECT p.sku, i.phash FROM product_images i JOIN products p ON p.id = i.product_id
		 WHERE i.phash IS NOT NULL AND i.product_id <> $1 AND i.verification_status <> 'REJECTED'`, pid)
	if err != nil {
		return "", 0, err
	}
	defer rows.Close()
	for rows.Next() {
		var sku, h string
		if err := rows.Scan(&sku, &h); err != nil {
			return "", 0, err
		}
		if v, err := strconv.ParseUint(h, 16, 64); err == nil {
			if d := bits.OnesCount64(v ^ want); d <= 4 {
				return sku, d, nil
			}
		}
	}
	return "", 0, rows.Err()
}

// Optimise produces the display image (WebP, at most 1600 px, never
// upscaled, metadata stripped) and a 400 px card-size variant, using libvips.
// It also returns the source's pixel size.
func Optimise(ctx context.Context, src []byte) (large, small []byte, w, h int, err error) {
	dir, err := os.MkdirTemp("", "catalog-img-")
	if err != nil {
		return nil, nil, 0, 0, err
	}
	defer os.RemoveAll(dir)
	in := filepath.Join(dir, "in")
	if err := os.WriteFile(in, src, 0o600); err != nil {
		return nil, nil, 0, 0, err
	}
	out, err := exec.CommandContext(ctx, "vipsheader", "-f", "width", in).Output()
	if err != nil {
		return nil, nil, 0, 0, fmt.Errorf("not a readable image: %w", err)
	}
	w, _ = strconv.Atoi(strings.TrimSpace(string(out)))
	out, err = exec.CommandContext(ctx, "vipsheader", "-f", "height", in).Output()
	if err != nil {
		return nil, nil, 0, 0, err
	}
	h, _ = strconv.Atoi(strings.TrimSpace(string(out)))
	if w <= 0 || h <= 0 || w*h > maxPixels {
		return nil, nil, 0, 0, fmt.Errorf("unusable image size %dx%d", w, h)
	}
	for _, v := range []struct {
		size string
		dst  *[]byte
	}{{"1600", &large}, {"400", &small}} {
		o := filepath.Join(dir, v.size+".webp")
		if b, err := exec.CommandContext(ctx, "vips", "thumbnail", in, o+"[Q=85,strip]", v.size, "--size", "down").CombinedOutput(); err != nil {
			return nil, nil, 0, 0, fmt.Errorf("vips: %v: %s", err, b)
		}
		if *v.dst, err = os.ReadFile(o); err != nil {
			return nil, nil, 0, 0, err
		}
	}
	return large, small, w, h, nil
}
