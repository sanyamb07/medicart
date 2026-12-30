package enquiries

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"log/slog"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/malware"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
	"github.com/sanyam/medicart/services/api/internal/storage"
)

// Prescription attachments for quote enquiries. A buyer (no account) uploads
// a file before sending; it is checked (type sniffed, size limited, malware
// scanned), stored privately and answered with a one-time token. Sending the
// enquiry with that token links the file to it. Staff open linked files
// through short-lived signed URLs; there is never a public URL. Files never
// linked are deleted after a day (PurgeUnlinkedAttachments).

const (
	maxAttachments        = 3
	attachmentPrefix      = "private/enquiry-attachments"
	unlinkedAttachmentTTL = 24 * time.Hour
)

// WithAttachments enables prescription uploads on quote enquiries.
func (h *Handlers) WithAttachments(store storage.Store, scanner malware.Scanner, maxBytes int64, urlTTL time.Duration) *Handlers {
	h.store, h.scanner, h.maxUpload, h.urlTTL = store, scanner, maxBytes, urlTTL
	return h
}

func tokenHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

type attachmentReply struct {
	Token       string `json:"token"`
	Name        string `json:"name"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
}

func (h *Handlers) uploadAttachment(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	if h.store == nil {
		httpx.Fail(c, httpx.ErrUnavailable.WithMessage("Attaching files isn't available right now. Send your enquiry without it and the team will tell you how to share it."))
		return
	}
	fh, err := c.FormFile("file")
	if err != nil {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Choose a photo or PDF of your prescription."))
		return
	}
	declared := fh.Header.Get("Content-Type")
	ext, err := storage.ValidatePrescriptionUpload(declared, fh.Size, h.maxUpload)
	if err != nil {
		httpx.Fail(c, httpx.ErrValidation.WithMessage(fmt.Sprintf("Upload a JPG, PNG, HEIC, WebP or PDF up to %d MB.", h.maxUpload>>20)))
		return
	}
	f, err := fh.Open()
	if err != nil {
		httpx.Fail(c, fmt.Errorf("open upload: %w", err))
		return
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, h.maxUpload+1))
	if err != nil {
		httpx.Fail(c, fmt.Errorf("read upload: %w", err))
		return
	}
	if len(data) == 0 || int64(len(data)) > h.maxUpload {
		httpx.Fail(c, httpx.ErrValidation.WithMessage(fmt.Sprintf("The file must be smaller than %d MB.", h.maxUpload>>20)))
		return
	}
	head := data
	if len(head) > 32 {
		head = head[:32]
	}
	// The bytes must really be the type claimed: a renamed file is refused.
	sniffed := storage.SniffContentType(head)
	if sniffExt, err := storage.ValidatePrescriptionUpload(sniffed, int64(len(data)), h.maxUpload); err != nil || sniffExt != ext {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("This file isn't a real photo or PDF. Upload a JPG, PNG, HEIC, WebP or PDF."))
		return
	}
	if h.scanner == nil {
		httpx.Fail(c, httpx.ErrUnavailable.WithMessage("Uploads are temporarily unavailable. Send your enquiry without the file and the team will tell you how to share it."))
		return
	}
	verdict, err := h.scanner.Scan(c.Request.Context(), data)
	if err != nil {
		httpx.Fail(c, httpx.ErrUnavailable.WithMessage("We couldn't check this file right now. Try again in a few minutes, or send your enquiry without it."))
		return
	}
	if !verdict.Clean {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("This file can't be accepted. Upload a clear photo or PDF of your prescription."))
		return
	}
	sum := sha256.Sum256(data)
	token := idgen.Token()
	key := storage.BuildKey(attachmentPrefix, businessID, idgen.Token(), ext)
	if _, err := h.store.Put(c.Request.Context(), storage.PutInput{
		Key: key, ContentType: sniffed, Visibility: storage.Private, Body: bytes.NewReader(data), Size: int64(len(data)),
	}); err != nil {
		httpx.Fail(c, fmt.Errorf("store attachment: %w", err))
		return
	}
	name := singleLine(fh.Filename)
	if len([]rune(name)) > 200 {
		name = string([]rune(name)[:200])
	}
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiry_attachments (business_id, token_hash, storage_key, original_name, content_type, size_bytes, sha256)
		VALUES ($1, $2, $3, NULLIF($4, ''), $5, $6, $7)`,
		businessID, tokenHash(token), key, name, sniffed, len(data), hex.EncodeToString(sum[:])); err != nil {
		_ = h.store.Delete(c.Request.Context(), key)
		httpx.Fail(c, fmt.Errorf("record attachment: %w", err))
		return
	}
	httpx.Created(c, attachmentReply{Token: token, Name: name, ContentType: sniffed, Size: int64(len(data))})
}

// deleteAttachment lets the buyer remove a file before sending. Only the
// holder of the token can, and only while it isn't part of an enquiry.
func (h *Handlers) deleteAttachment(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var key string
	err := h.repo.pool.QueryRow(c.Request.Context(), `
		DELETE FROM enquiry_attachments WHERE business_id = $1 AND token_hash = $2 AND enquiry_id IS NULL
		RETURNING storage_key`, businessID, tokenHash(c.Param("token"))).Scan(&key)
	if err == nil && h.store != nil {
		_ = h.store.Delete(c.Request.Context(), key)
	}
	c.Status(204)
}

// linkAttachments attaches uploaded files to a new enquiry inside its
// transaction. Every token must be fresh, unused and from this business.
func linkAttachments(ctx context.Context, q db.Querier, businessID, enquiryID string, tokens []string) (int, error) {
	if len(tokens) == 0 {
		return 0, nil
	}
	hashes := make([]string, 0, len(tokens))
	seen := map[string]bool{}
	for _, t := range tokens {
		t = strings.TrimSpace(t)
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		hashes = append(hashes, tokenHash(t))
	}
	tag, err := q.Exec(ctx, `
		UPDATE enquiry_attachments SET enquiry_id = $1, linked_at = now()
		 WHERE business_id = $2 AND token_hash = ANY($3) AND enquiry_id IS NULL AND created_at > now() - $4::interval`,
		enquiryID, businessID, hashes, fmt.Sprintf("%d seconds", int(unlinkedAttachmentTTL.Seconds())))
	if err != nil {
		return 0, fmt.Errorf("link attachments: %w", err)
	}
	if int(tag.RowsAffected()) != len(hashes) {
		return 0, httpx.ErrValidation.WithMessage("Your prescription upload has expired. Remove it and attach it again.")
	}
	return len(hashes), nil
}

// Attachment is a file staff can open from an enquiry.
type Attachment struct {
	ID          string    `json:"id"`
	Name        *string   `json:"name"`
	ContentType string    `json:"contentType"`
	Size        int64     `json:"size"`
	CreatedAt   time.Time `json:"createdAt"`
	URL         string    `json:"url"` // short-lived signed URL
}

func (h *Handlers) listAttachments(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	rows, err := h.repo.pool.Query(c.Request.Context(), `
		SELECT a.id::text, a.original_name, a.content_type, a.size_bytes, a.created_at, a.storage_key
		  FROM enquiry_attachments a JOIN enquiries e ON e.id = a.enquiry_id
		 WHERE e.business_id = $1 AND e.id::text = $2 ORDER BY a.created_at`, businessID, c.Param("id"))
	if err != nil {
		httpx.Fail(c, fmt.Errorf("list attachments: %w", err))
		return
	}
	defer rows.Close()
	out := []Attachment{}
	for rows.Next() {
		var a Attachment
		var key string
		if err := rows.Scan(&a.ID, &a.Name, &a.ContentType, &a.Size, &a.CreatedAt, &key); err != nil {
			httpx.Fail(c, err)
			return
		}
		if h.store != nil {
			if u, err := h.store.SignedURL(c.Request.Context(), key, h.urlTTL); err == nil {
				a.URL = u
			}
		}
		out = append(out, a)
	}
	if err := rows.Err(); err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, out)
}

// PurgeUnlinkedAttachments deletes uploads that were never sent with an
// enquiry. Run it periodically.
func (h *Handlers) PurgeUnlinkedAttachments(ctx context.Context) {
	rows, err := h.repo.pool.Query(ctx, `
		DELETE FROM enquiry_attachments WHERE enquiry_id IS NULL AND created_at < now() - $1::interval RETURNING storage_key`,
		fmt.Sprintf("%d seconds", int(unlinkedAttachmentTTL.Seconds())))
	if err != nil {
		slog.Warn("purge enquiry attachments", "err", err)
		return
	}
	defer rows.Close()
	n := 0
	for rows.Next() {
		var key string
		if rows.Scan(&key) == nil && h.store != nil {
			_ = h.store.Delete(ctx, key)
			n++
		}
	}
	if n > 0 {
		slog.Info("purged unsent enquiry attachments", "count", n)
	}
}
