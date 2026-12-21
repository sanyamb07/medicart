package enrichment

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/photo"
	"github.com/sanyam/medicart/services/api/internal/storage"
)

var (
	photoTypes  = map[string]string{"FRONT": "", "BACK": "", "SIDE": "", "CONTENTS": "", "OTHER": ""}
	photoRights = map[string]string{"OWN_PHOTO": "own_photo", "PERMISSION_GRANTED": "manufacturer_supplied", "LICENSED": "licensed_source"}
	photoFormat = map[string]string{"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
)

const minPhotoSide = 600 // smaller than this, pack text cannot be read

// uploadPhoto stores a photo staff took or were given: multipart fields file,
// imageType, rights, rightsNote and packText. It waits for review like every
// other photo; uploading never shows anything to customers.
func (h *Handlers) uploadPhoto(c *gin.Context) {
	if h.store == nil {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Photo upload is not set up on this server."))
		return
	}
	fail := func(msg string) { httpx.Fail(c, httpx.ErrValidation.WithMessage(msg)) }
	file, _, err := c.Request.FormFile("file")
	if err != nil {
		fail("Choose a photo that is not larger than the upload limit.")
		return
	}
	defer file.Close()
	body, err := io.ReadAll(file)
	if err != nil {
		fail("The photo could not be read. Try again.")
		return
	}
	typ, rights := c.PostForm("imageType"), c.PostForm("rights")
	rightsNote, packText := strings.TrimSpace(c.PostForm("rightsNote")), strings.TrimSpace(c.PostForm("packText"))
	sourceType, okRights := photoRights[rights]
	_, okType := photoTypes[typ]
	switch {
	case !okType:
		fail("Choose what the photo shows.")
		return
	case !okRights:
		fail("Say where the photo is from.")
		return
	case rights != "OWN_PHOTO" && rightsNote == "":
		fail("Write who gave permission and when, for example the maker's email and its date.")
		return
	case packText == "":
		fail("Type the brand and strength exactly as printed on the pack.")
		return
	}
	ct := http.DetectContentType(body)
	format, ok := photoFormat[ct]
	if !ok {
		fail("Use a JPG, PNG or WebP photo. On an iPhone, choose Most Compatible in Camera settings.")
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 45*time.Second)
	defer cancel()
	id := c.Param("id")
	var sku, name string
	if err := h.svc.pool.QueryRow(ctx, `SELECT sku, name FROM products WHERE id = $1`, id).Scan(&sku, &name); err != nil {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	h256 := sha256.Sum256(body)
	sum := hex.EncodeToString(h256[:])
	var other string
	if err := h.svc.pool.QueryRow(ctx, `SELECT p.name FROM product_images i JOIN products p ON p.id = i.product_id WHERE i.content_sha256 = $1 LIMIT 1`, sum).Scan(&other); err == nil {
		fail("This exact photo is already saved for " + other + ".")
		return
	}
	large, small, w, hgt, err := photo.Optimise(ctx, body)
	if err != nil {
		fail("This file could not be opened as a photo.")
		return
	}
	if min(w, hgt) < minPhotoSide {
		fail(fmt.Sprintf("The photo is only %d × %d. Use one at least %d on each side so the pack can be read.", w, hgt, minPhotoSide))
		return
	}
	ph, err := photo.DHash(ctx, body)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	var notes []string
	if near, _, err := photo.NearDuplicate(ctx, h.svc.pool, ph, id); err != nil {
		httpx.Fail(c, err)
		return
	} else if near != "" {
		notes = append(notes, "SIMILAR_LAYOUT: looks like the photo of "+near+"; confirm the strength printed on this pack")
	}
	if min(w, hgt) < 1000 {
		notes = append(notes, fmt.Sprintf("LOW_RESOLUTION: %dx%d (not upscaled)", w, hgt))
	}

	stem := photo.KeyStem(sku, name, typ, sum)
	// Phone photos carry the place they were taken, so the untouched original
	// is private. The public copies have that information removed.
	for _, f := range []storage.PutInput{
		{Key: stem + ".webp", ContentType: "image/webp", Visibility: storage.Public, Body: bytes.NewReader(large), Size: int64(len(large))},
		{Key: stem + "-400.webp", ContentType: "image/webp", Visibility: storage.Public, Body: bytes.NewReader(small), Size: int64(len(small))},
		{Key: "private/photo-originals/" + sku + "/" + sum + "." + format, ContentType: ct, Visibility: storage.Private, Body: bytes.NewReader(body), Size: int64(len(body))},
	} {
		if _, err := h.store.Put(ctx, f); err != nil {
			httpx.Fail(c, fmt.Errorf("store photo: %w", err))
			return
		}
	}
	url, err := h.store.PublicURL(stem + ".webp")
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	source := map[string]string{"OWN_PHOTO": "OneTrueDose staff photo", "PERMISSION_GRANTED": "Supplied by the maker", "LICENSED": "Licensed photo"}[rights]
	var imageID string
	if err := h.svc.pool.QueryRow(ctx, `
		WITH img AS (
		  INSERT INTO product_images (product_id, storage_key, alt_text, sort_order, source_name, visible_pack_text, content_sha256, is_placeholder,
		                              verification_status, width, height, format, source_type, qa_notes, phash, image_type, license_status, license_note)
		  SELECT id, $2, name, array_position(ARRAY['FRONT','CONTENTS','BACK','SIDE','OTHER'], $3::text) - 1, $4, $5, $6, FALSE,
		         'PENDING', $7, $8, $9, $10, NULLIF($11,''), $12, $3, $13, NULLIF($14,'') FROM products WHERE id = $1
		  RETURNING id),
		e AS (
		  UPDATE product_enrichment SET image_status = CASE WHEN image_status = 'verified' THEN image_status ELSE 'needs_review' END,
		         image_research_status = CASE WHEN image_research_status = 'APPROVED' THEN image_research_status ELSE 'PHARMACIST_REVIEW_PENDING' END
		   WHERE product_id = $1)
		SELECT id::text FROM img`,
		id, url, typ, source, packText, sum, w, hgt, format, sourceType, strings.Join(notes, "; "), ph, rights, rightsNote).Scan(&imageID); err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.Created(c, gin.H{"id": imageID, "url": url})
}
