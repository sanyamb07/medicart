package integration_test

import (
	"context"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// The Form filter: FormCounts lists the dosage forms a listing contains (as if
// no form were chosen), and Form narrows the listing to one of them.
func TestFormFilterAndCounts(t *testing.T) {
	ctx := context.Background()
	a := insertProduct(t, "Formtest Zeta Tablet", "FORM-A", "formtest-zeta-tablet", 1000, 1200, false)
	b := insertProduct(t, "Formtest Zeta Forte Tablet", "FORM-B", "formtest-zeta-forte-tablet", 1000, 1200, false)
	c := insertProduct(t, "Formtest Zeta Capsule", "FORM-C", "formtest-zeta-capsule", 1000, 1200, false)
	for id, form := range map[string]string{a: "TABLET", b: "TABLET", c: "CAPSULE"} {
		if _, err := pool.Exec(ctx, `UPDATE products SET dosage_form = $2 WHERE id = $1`, id, form); err != nil {
			t.Fatal(err)
		}
	}
	repo := catalog.NewRepo(pool)
	f := catalog.ListFilter{Query: "formtest zeta", Form: "CAPSULE"}

	counts, err := repo.FormCounts(ctx, tenancy.DefaultBusinessID, f)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]int{}
	for _, fc := range counts {
		got[fc.Code] = fc.Count
		if fc.Name == "" {
			t.Fatalf("form %s has no label", fc.Code)
		}
	}
	if got["TABLET"] != 2 || got["CAPSULE"] != 1 || len(got) != 2 {
		t.Fatalf("counts ignore the chosen form and cover the query: got %v", got)
	}

	list, total, err := repo.ListForBusiness(ctx, tenancy.DefaultBusinessID, f)
	if err != nil {
		t.Fatal(err)
	}
	if total != 1 || len(list) != 1 || list[0].Slug != "formtest-zeta-capsule" {
		t.Fatalf("form=CAPSULE: got %d of %d: %+v", len(list), total, list)
	}
}
