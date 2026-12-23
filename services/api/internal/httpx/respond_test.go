package httpx

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
)

// Text PostgreSQL cannot store (a null character) is the caller's mistake,
// not a server error.
func TestUnstorableTextIsBadRequest(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for code, want := range map[string]int{"22021": http.StatusBadRequest, "22P05": http.StatusBadRequest, "42P01": http.StatusInternalServerError} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodGet, "/", nil)
		Fail(c, fmt.Errorf("list products: %w", &pgconn.PgError{Code: code}))
		if w.Code != want {
			t.Errorf("SQLSTATE %s: %d, want %d", code, w.Code, want)
		}
	}
}

func TestMinMessageFitsTheType(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var body struct {
		Qty  int    `json:"qty" binding:"min=1"`
		Name string `json:"name" binding:"min=2"`
	}
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"qty":0,"name":"a"}`))
	f := AsAPIError(Bind(c, &body)).Fields
	if f["qty"] != "Must be 1 or more." || f["name"] != "Must be at least 2 characters." {
		t.Errorf("messages: %v", f)
	}
}
