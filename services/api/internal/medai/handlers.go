package medai

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

const (
	maxFileBytes    = 8 << 20 // the API accepts larger images, but phone photos fit easily
	maxMessageChars = 2000
	maxAlternatives = 4
	maxVocabulary   = 1000
)

var allowedTypes = map[string]bool{
	"image/jpeg": true, "image/png": true, "image/webp": true, "image/gif": true, "application/pdf": true,
}

// Handlers serve the AI helper. svc is nil when AI is switched off
// (AI_DRIVER is not "anthropic"): the status says so and ask refuses.
type Handlers struct {
	svc *Service
	log *slog.Logger
}

func NewHandlers(svc *Service, log *slog.Logger) *Handlers { return &Handlers{svc: svc, log: log} }

// RegisterStatus is cheap and public; Register is the rate-limited AI call.
func (h *Handlers) RegisterStatus(r gin.IRouter) { r.GET("/ai/status", h.status) }
func (h *Handlers) Register(r gin.IRouter)       { r.POST("/ai/ask", h.ask) }

// RegisterMatch adds GET /ai/match (typing suggestions; give it its own,
// more generous rate limit than /ai/ask).
func (h *Handlers) RegisterMatch(r gin.IRouter) { r.GET("/ai/match", h.match) }

// RegisterVocabulary adds GET /ai/vocabulary: the names a browser's speech
// recognition may be told to expect. Public catalogue names only.
func (h *Handlers) RegisterVocabulary(r gin.IRouter) { r.GET("/ai/vocabulary", h.vocabulary) }

func (h *Handlers) vocabulary(c *gin.Context) {
	if h.svc == nil {
		httpx.Fail(c, httpx.ErrUnavailable.WithMessage("The AI helper is not switched on."))
		return
	}
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	words, err := h.svc.Vocabulary(c.Request.Context(), businessID, maxVocabulary)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, words)
}

// match serves GET /ai/match?q=: catalogue suggestions for a medicine name
// while it is typed. Rules only, no AI call; nothing is chosen.
func (h *Handlers) match(c *gin.Context) {
	if h.svc == nil {
		httpx.Fail(c, httpx.ErrUnavailable.WithMessage("The AI helper is not switched on."))
		return
	}
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	q := strings.TrimSpace(c.Query("q"))
	if r := []rune(q); len(r) > 120 {
		q = string(r[:120])
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Second)
	defer cancel()
	res, err := h.svc.Candidates(ctx, businessID, q)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=60")
	httpx.OK(c, res)
}

func (h *Handlers) status(c *gin.Context) {
	httpx.OK(c, gin.H{"enabled": h.svc != nil, "photos": h.svc != nil && h.svc.PhotosEnabled()})
}

func (h *Handlers) ask(c *gin.Context) {
	if h.svc == nil {
		httpx.Fail(c, httpx.ErrUnavailable.WithMessage("The AI helper is not switched on."))
		return
	}
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxFileBytes+64<<10)
	if err := c.Request.ParseMultipartForm(1 << 20); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			httpx.Fail(c, httpx.ErrPayloadLarge.WithMessage("That file is over 8 MB. Try a smaller photo."))
			return
		}
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Send the request as multipart/form-data."))
		return
	}
	message := strings.TrimSpace(c.Request.FormValue("message"))
	if len([]rune(message)) > maxMessageChars {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Keep the message under 2,000 characters."))
		return
	}

	var upload *Upload
	if f, _, err := c.Request.FormFile("file"); err == nil {
		defer f.Close()
		data, err := io.ReadAll(io.LimitReader(f, maxFileBytes+1))
		if err != nil {
			httpx.Fail(c, httpx.ErrValidation.WithMessage("The file could not be read."))
			return
		}
		if len(data) > maxFileBytes {
			httpx.Fail(c, httpx.ErrPayloadLarge.WithMessage("That file is over 8 MB. Try a smaller photo."))
			return
		}
		// Trust the bytes, not the browser's label.
		mt := http.DetectContentType(data)
		if i := strings.IndexByte(mt, ';'); i >= 0 {
			mt = mt[:i]
		}
		if !allowedTypes[mt] {
			httpx.Fail(c, httpx.ErrValidation.WithMessage("Upload a JPG, PNG, WebP or PDF. (iPhone HEIC photos: share them as JPG, or take a screenshot.)"))
			return
		}
		upload = &Upload{MediaType: mt, Data: data}
	}
	if message == "" && upload == nil {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Type what you need, or upload a prescription or a photo of the pack."))
		return
	}

	ctx := c.Request.Context()
	if c.Request.FormValue("source") == "voice" {
		h := VoiceHints{Lang: c.Request.FormValue("lang")}
		for _, a := range c.Request.Form["alt"] {
			if a = strings.TrimSpace(a); a != "" && a != message && len([]rune(a)) <= maxMessageChars && len(h.Alternatives) < maxAlternatives {
				h.Alternatives = append(h.Alternatives, a)
			}
		}
		ctx = WithVoice(ctx, h)
	}
	ans, err := h.svc.Ask(ctx, businessID, message, upload)
	if err != nil {
		if errors.Is(err, ErrPhotoNeedsAI) {
			httpx.Fail(c, httpx.ErrValidation.WithMessage("Reading photos isn't switched on yet. Type the medicine names instead, or send the photo to the supplier with your quote list."))
			return
		}
		if errors.Is(err, ErrUnavailable) && upload != nil {
			h.log.Warn("ai helper: no reading", "error", err.Error(), "with_file", true)
			httpx.Fail(c, httpx.ErrUnavailable.WithMessage("I couldn't read that photo just now. Type the medicine names instead, or send the photo to the supplier with your quote list."))
			return
		}
		if errors.Is(err, ErrUnavailable) {
			// No buyer text or image in the log: only why it failed.
			h.log.Warn("ai helper: no reading", "error", err.Error(), "with_file", upload != nil)
			httpx.Fail(c, httpx.ErrUnavailable.WithMessage("The AI helper couldn't read that just now. Try again, or search the catalogue by name."))
			return
		}
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, ans)
}
