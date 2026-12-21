package integration_test

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"io/fs"
	"maps"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	osexec "os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/enrichment"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/storage"
)

func addPhoto(t *testing.T, productID, url, typ string, sort int) (id string) {
	t.Helper()
	if err := pool.QueryRow(context.Background(), `
		INSERT INTO product_images (product_id, storage_key, alt_text, is_placeholder, verification_status, qa_status, image_type, sort_order)
		VALUES ($1, $2, 'x', FALSE, 'PENDING', 'QA_PASSED', $3, $4) RETURNING id::text`, productID, url, typ, sort).Scan(&id); err != nil {
		t.Fatalf("add photo: %v", err)
	}
	return id
}

func imageStatus(t *testing.T, id string) (s string) {
	t.Helper()
	if err := pool.QueryRow(context.Background(), `SELECT image_status || '/' || image_research_status FROM product_enrichment WHERE product_id = $1`, id).Scan(&s); err != nil {
		t.Fatal(err)
	}
	return s
}

// A second photo is hidden until approved, and refusing it leaves the first
// one (and the product's "genuine photo" state) alone.
func TestGalleryShowsOnlyApprovedPhotosInOrder(t *testing.T) {
	r, _ := imageRouter(t)
	ctx := context.Background()
	id, slug := productWithCandidate(t, "")
	var front string
	if err := pool.QueryRow(ctx, `SELECT id::text FROM product_images WHERE product_id = $1 AND NOT is_placeholder`, id).Scan(&front); err != nil {
		t.Fatal(err)
	}
	back := addPhoto(t, id, "http://cdn.test/products/back.webp", "BACK", 2)
	wrong := addPhoto(t, id, "http://cdn.test/products/wrong.webp", "SIDE", 3)
	path := "/admin/enrichment/products/" + id

	decide := func(img, d string) {
		t.Helper()
		if code, body := call(t, r, http.MethodPatch, path, map[string]any{"imageDecision": d, "imageId": img}); code != 200 {
			t.Fatalf("%s: %d %v", d, code, body)
		}
	}
	photos := func() (out []string) {
		t.Helper()
		p, err := catalogRepo.GetBySlug(ctx, slug)
		if err != nil {
			t.Fatal(err)
		}
		for _, x := range p.Photos {
			out = append(out, x.Type+" "+x.URL)
		}
		return out
	}
	if got := photos(); len(got) != 0 {
		t.Fatalf("unapproved photos or the illustration in the gallery: %v", got)
	}
	decide(front, "APPROVE")
	if got := photos(); len(got) != 1 {
		t.Fatalf("one approved photo, gallery = %v", got)
	}
	decide(wrong, "WRONG_MEDICINE")
	if s := imageStatus(t, id); s != "verified/APPROVED" {
		t.Fatalf("rejecting an extra photo changed the product to %s", s)
	}
	decide(back, "APPROVE")
	want := []string{"FRONT http://cdn.test/products/x.webp", "BACK http://cdn.test/products/back.webp"}
	if got := photos(); len(got) != 2 || got[0] != want[0] || got[1] != want[1] {
		t.Fatalf("gallery = %v, want %v", got, want)
	}

	// Reorder: the back becomes the main photo everywhere.
	if code, body := call(t, r, http.MethodPut, path+"/images/order", map[string]any{"imageIds": []string{back, front}}); code != 200 {
		t.Fatalf("reorder: %d %v", code, body)
	}
	if got := customerImage(t, slug); got != "http://cdn.test/products/back.webp" {
		t.Fatalf("main photo after reorder = %q", got)
	}
	_, admin := call(t, r, http.MethodGet, path+"/images", nil)
	if l := admin["data"].([]any); l[0].(map[string]any)["id"] != back || l[1].(map[string]any)["id"] != front {
		t.Error("the admin list does not follow the gallery order")
	}
	second := addPhoto(t, id, "http://cdn.test/products/front2.webp", "FRONT", 0)
	decide(second, "APPROVE")
	if got := customerImage(t, slug); got != "http://cdn.test/products/back.webp" {
		t.Fatalf("a newly approved photo took the main place: %q", got)
	}
	decide(second, "REJECTED")
	for _, bad := range [][]string{{back}, {back, front, wrong}, {back, back}} {
		if code, _ := call(t, r, http.MethodPut, path+"/images/order", map[string]any{"imageIds": bad}); code != 422 && code != 400 {
			t.Errorf("order %v accepted with %d", bad, code)
		}
	}
}

func TestPhotoCoverageCountsEachProductOnce(t *testing.T) {
	r, _ := imageRouter(t)
	ctx := context.Background()
	id, _ := productWithCandidate(t, "")
	name := "Coverage Tablets " + randomSuffix()
	for _, m := range [][2]string{{name, "A"}, {name + " Group", "C"}} {
		if _, err := pool.Exec(ctx, `WITH m AS (INSERT INTO mcats (name, rank) VALUES ($1, $2) RETURNING id) INSERT INTO product_mcats SELECT id, $3 FROM m`, m[0], m[1], id); err != nil {
			t.Fatal(err)
		}
	}
	read := func() (mcat, totalA, all map[string]any) {
		t.Helper()
		code, body := call(t, r, http.MethodGet, "/admin/enrichment/photo-coverage", nil)
		if code != 200 {
			t.Fatalf("coverage: %d %v", code, body)
		}
		d := body["data"].(map[string]any)
		for _, x := range d["mcats"].([]any) {
			if m := x.(map[string]any); m["name"] == name {
				mcat = m
			}
		}
		for _, x := range d["totals"].([]any) {
			switch m := x.(map[string]any); m["rank"] {
			case "A":
				totalA = m
			case "all":
				all = m
			}
		}
		return
	}
	mcat, a, all := read()
	if mcat["total"] != 1.0 || mcat["none"] != 1.0 || mcat["pending"] != 1.0 {
		t.Fatalf("a pending photo must count as none, waiting for review: %v", mcat)
	}
	if a["total"] != 1.0 {
		t.Fatalf("product in ranks A and C must count once, under A: %v", a)
	}
	var active float64
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM products WHERE is_active`).Scan(&active); err != nil {
		t.Fatal(err)
	}
	if all["total"] != active {
		t.Fatalf("all = %v, want every active product (%v)", all["total"], active)
	}
	if code, body := call(t, r, http.MethodPatch, "/admin/enrichment/products/"+id, map[string]any{"imageDecision": "APPROVE"}); code != 200 {
		t.Fatalf("approve: %d %v", code, body)
	}
	if mcat, _, _ = read(); mcat["one"] != 1.0 || mcat["two"] != 0.0 || mcat["photos"] != 1.0 || mcat["none"] != 0.0 {
		t.Fatalf("after approval: %v", mcat)
	}
	code, body := call(t, r, http.MethodGet, "/admin/enrichment/photo-products?rank=A&photos=some", nil)
	if code != 200 {
		t.Fatalf("products: %d %v", code, body)
	}
	if items := body["data"].(map[string]any)["items"].([]any); len(items) != 1 || items[0].(map[string]any)["id"] != id {
		t.Fatalf("rank A with a photo = %v", items)
	}
}

func TestStaffPhotoUploadWaitsForReview(t *testing.T) {
	if _, err := osexec.LookPath("vips"); err != nil {
		t.Skip("vips is not installed")
	}
	ctx := context.Background()
	dir := t.TempDir()
	store, err := storage.NewLocal(dir, "http://api.test", []byte("test-secret-test-secret-test-secret"))
	if err != nil {
		t.Fatal(err)
	}
	_, userID := imageRouter(t)
	r := gin.New()
	enrichment.NewHandlers(enrichment.NewService(pool, "")).WithPhotoStore(store).RegisterPlatformAdmin(r.Group("/admin", func(c *gin.Context) {
		c.Set(httpx.CtxUserID, userID)
		c.Set(httpx.CtxUserRoles, []string{httpx.RolePlatformSuperAdmin})
	}))
	id, slug := productWithCandidate(t, "")
	path := "/admin/enrichment/products/" + id
	if code, body := call(t, r, http.MethodPatch, path, map[string]any{"imageDecision": "APPROVE"}); code != 200 {
		t.Fatalf("approve: %d %v", code, body)
	}

	picture := func(w, h int, seed uint8) []byte {
		img := image.NewRGBA(image.Rect(0, 0, w, h))
		for i := range img.Pix {
			img.Pix[i] = uint8(i/97) ^ seed
		}
		var b bytes.Buffer
		if err := png.Encode(&b, img); err != nil {
			t.Fatal(err)
		}
		return b.Bytes()
	}
	send := func(file []byte, fields map[string]string) (int, map[string]any) {
		t.Helper()
		var b bytes.Buffer
		mw := multipart.NewWriter(&b)
		for k, v := range fields {
			_ = mw.WriteField(k, v)
		}
		fw, _ := mw.CreateFormFile("file", "pack.png")
		_, _ = fw.Write(file)
		mw.Close()
		req := httptest.NewRequest(http.MethodPost, path+"/images", &b)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		var out map[string]any
		_ = json.Unmarshal(w.Body.Bytes(), &out)
		return w.Code, out
	}
	own := map[string]string{"imageType": "BACK", "rights": "OWN_PHOTO", "packText": "Image Flow 10mg"}
	with := func(k, v string) map[string]string {
		m := maps.Clone(own)
		m[k] = v
		return m
	}
	good := picture(1200, 1200, 1)
	for name, bad := range map[string]struct {
		file   []byte
		fields map[string]string
	}{
		"not a picture":               {[]byte("<svg onload=alert(1)>"), own},
		"too small to read":           {picture(500, 900, 2), own},
		"no pack text":                {good, with("packText", " ")},
		"unknown view":                {good, with("imageType", "GOOGLE")},
		"unknown rights":              {good, with("rights", "FOUND_ONLINE")},
		"permission without evidence": {good, with("rights", "PERMISSION_GRANTED")},
	} {
		if code, body := send(bad.file, bad.fields); code != 422 && code != 400 {
			t.Errorf("%s: accepted with %d %v", name, code, body)
		}
	}
	code, body := send(good, own)
	if code != 201 {
		t.Fatalf("upload: %d %v", code, body)
	}
	img := body["data"].(map[string]any)["id"].(string)
	if code, _ := send(good, own); code == 201 {
		t.Error("the same file was stored twice")
	}

	gallery := func() int {
		p, err := catalogRepo.GetBySlug(ctx, slug)
		if err != nil {
			t.Fatal(err)
		}
		return len(p.Photos)
	}
	if n := gallery(); n != 1 {
		t.Fatalf("an unreviewed upload changed the gallery: %d photos", n)
	}
	if s := imageStatus(t, id); s != "verified/APPROVED" {
		t.Fatalf("an upload changed the approved product to %s", s)
	}
	// The untouched original (it can hold a location) must have no public URL.
	private := 0
	_ = filepath.WalkDir(dir, func(p string, d fs.DirEntry, _ error) error {
		if rel, _ := filepath.Rel(dir, p); !d.IsDir() && strings.HasSuffix(rel, ".png") {
			private++
			if _, err := store.PublicURL(rel); err == nil {
				t.Errorf("original %s has a public URL", rel)
			}
		}
		return nil
	})
	if private != 1 {
		t.Errorf("%d originals kept, want 1", private)
	}

	for _, step := range []struct {
		decision string
		want     int
	}{{"APPROVE", 2}, {"REJECTED", 1}} { // approved, then taken down again
		if code, body := call(t, r, http.MethodPatch, path, map[string]any{"imageDecision": step.decision, "imageId": img}); code != 200 {
			t.Fatalf("%s: %d %v", step.decision, code, body)
		}
		if n := gallery(); n != step.want {
			t.Fatalf("after %s: %d photos, want %d", step.decision, n, step.want)
		}
	}
	// "Replace with URL" adds a candidate; the approved photo stays live.
	if code, body := call(t, r, http.MethodPatch, path, map[string]any{"imageUrl": "http://cdn.test/products/new.webp", "imageSource": "Maker"}); code != 200 {
		t.Fatalf("replace: %d %v", code, body)
	}
	if n := gallery(); n != 1 {
		t.Fatalf("replacing hid the approved photo: %d left", n)
	}
}

// Publishing a batch twice changes nothing the second time, and a photo a
// person rejected is never put back.
func TestPublishingABatchIsRepeatable(t *testing.T) {
	imageRouter(t)
	ctx := context.Background()
	id, slug := productWithCandidate(t, "")
	exec(t, `DELETE FROM product_images WHERE product_id = $1 AND NOT is_placeholder`, id)
	img := addPhoto(t, id, "http://cdn.test/products/pub.webp", "FRONT", 0)
	exec(t, `UPDATE product_images SET content_sha256 = 'pub-sha' WHERE id = $1`, img)
	publish := func() bool {
		t.Helper()
		var changed bool
		if err := pool.InTx(ctx, func(q db.Querier) (err error) {
			changed, err = enrichment.PublishPhoto(ctx, q, id, "pub-sha", 7, "note")
			return err
		}); err != nil {
			t.Fatal(err)
		}
		return changed
	}
	if !publish() || publish() {
		t.Fatal("the first run must publish and the second must change nothing")
	}
	var batch int
	if err := pool.QueryRow(ctx, `SELECT publish_batch FROM product_images WHERE id = $1 AND verification_status = 'VERIFIED'`, img).Scan(&batch); err != nil || batch != 7 {
		t.Fatalf("batch %d, %v", batch, err)
	}
	if got := customerImage(t, slug); got != "http://cdn.test/products/pub.webp" {
		t.Fatalf("customers see %q", got)
	}
	exec(t, `UPDATE product_images SET verification_status = 'REJECTED' WHERE id = $1`, img)
	if publish() {
		t.Fatal("a rejected photo came back")
	}
}
