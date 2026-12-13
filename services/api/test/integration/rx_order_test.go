package integration_test

import (
	"bytes"
	"context"
	"errors"
	"testing"
	"time"

	"github.com/sanyam/medicart/services/api/internal/cart"
	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/orderpolicy"
	"github.com/sanyam/medicart/services/api/internal/orders"
	"github.com/sanyam/medicart/services/api/internal/prescriptions"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// A guest orders a prescription medicine: nothing moves towards payment until
// a pharmacist approves the prescription attached to that order.
func TestPrescriptionOrderNeedsPharmacist(t *testing.T) {
	ctx, biz := context.Background(), tenancy.DefaultBusinessID
	must := func(_ any, err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	const mobile = "9876505050"
	rxID := insertProduct(t, "Rx Cleared", "RXO-OK", "rxo-ok", 1000, 1200, true)
	heldID := insertProduct(t, "Rx Held", "RXO-HELD", "rxo-held", 1000, 1200, true)
	insertBatch(t, rxID, 500, 400)
	insertBatch(t, heldID, 500, 400)
	must(pool.Exec(ctx, `UPDATE products SET online_rx_approved = TRUE WHERE id = $1`, rxID))
	// A controlled substance can never be cleared, whoever asks.
	if _, err := pool.Exec(ctx, `UPDATE products SET online_rx_approved = TRUE, is_controlled_substance = TRUE WHERE id = $1`, heldID); err == nil {
		t.Fatal("a controlled substance was cleared for online sale")
	}

	approved, err := catalog.NewRepo(pool).ApprovedRxSKUs(ctx)
	if err != nil || len(approved) != 1 || approved[0] != "RXO-OK" {
		t.Fatalf("approved = %v, %v", approved, err)
	}
	policy := orderpolicy.New([]string{"OTHER", "RXO-HELD"}).WithRx(approved)
	repo := catalog.NewRepo(pool)
	repo.SetOrderPolicy(policy)
	if list, n, err := repo.ListForBusiness(ctx, biz, catalog.ListFilter{OrderableOnly: true}); err != nil || n != 1 || list[0].SKU != "RXO-OK" {
		t.Fatalf("orderable listing: n=%d err=%v", n, err)
	}

	carts := cart.NewService(pool)
	carts.SetOrderPolicy(policy)
	newCart := func() string {
		id, _, err := carts.GetOrCreateGuestCart(ctx, biz, "")
		must(nil, err)
		must(nil, carts.AddItem(ctx, id, rxID, 10))
		return id
	}
	cartID := newCart()
	if err := carts.AddItem(ctx, cartID, heldID, 10); !errors.Is(err, cart.ErrNotOrderable) {
		t.Fatalf("held prescription product: %v", err)
	}
	in := orders.CreateInput{CartID: cartID, BusinessID: biz, RecipientName: "T", ContactMobile: mobile,
		AddressLine1: "1 Road", City: "Mumbai", State: "Maharashtra", PINCode: "400001"}
	svc := orders.NewService(pool, carts, shipSvc, true)

	// The database refuses the sale until a legal sign-off is recorded.
	if _, err := svc.Create(ctx, in); err == nil {
		t.Fatal("prescription order accepted without a recorded sign-off")
	}
	must(pool.Exec(ctx, `UPDATE markets SET legal_basis='SIGNED_OFF', legal_signoff_by='test', legal_signoff_at=now(), rx_sales_enabled=TRUE WHERE code='IN'`))
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `UPDATE markets SET rx_sales_enabled=FALSE, legal_basis='GRANDFATHERED', legal_signoff_by=NULL, legal_signoff_at=NULL WHERE code='IN'`)
	})
	o, err := svc.Create(ctx, in)
	must(o, err)

	blocked := func(when string) {
		t.Helper()
		if _, err := svc.ConfirmWhatsApp(ctx, rec, biz, o.ID, staffUserID); err == nil {
			t.Fatalf("%s: order confirmed without an approved prescription", when)
		}
		if _, err := svc.UpdateStatus(ctx, rec, biz, o.ID, orders.StatusAwaitingPayment, "", staffUserID); err == nil {
			t.Fatalf("%s: order moved to payment without an approved prescription", when)
		}
	}
	blocked("no file")

	jpeg := append([]byte{0xFF, 0xD8, 0xFF, 0xE0}, bytes.Repeat([]byte{0x00}, 64)...)
	upload := func() *prescriptions.Prescription {
		t.Helper()
		customerID, b, err := svc.PrescriptionTarget(ctx, o.ID)
		must(nil, err)
		rx, err := prescriptionSvc.Upload(ctx, b, customerID, "rx.jpg", "image/jpeg", int64(len(jpeg)), bytes.NewReader(jpeg))
		must(rx, err)
		return rx
	}

	// Somebody else's approved prescription cannot be borrowed.
	stranger, err := prescriptionSvc.Upload(ctx, biz, insertCustomer(t, "9876505051"), "x.jpg", "image/jpeg", int64(len(jpeg)), bytes.NewReader(jpeg))
	must(stranger, err)
	if err := svc.AttachPrescription(ctx, o.ID, stranger.ID); err == nil {
		t.Fatal("another customer's prescription was accepted")
	}

	first := upload()
	must(nil, svc.AttachPrescription(ctx, o.ID, first.ID))
	blocked("waiting for review")
	note := "Please send a clearer photo"
	must(prescriptionSvc.Review(ctx, biz, first.ID, staffUserID, "REJECTED", &note))
	blocked("rejected")
	seen, err := svc.GetByReferenceForCustomer(ctx, o.Reference, mobile)
	must(seen, err)
	if seen.Prescription == nil || seen.Prescription.Status != "REJECTED" || seen.Prescription.Note == nil || *seen.Prescription.Note != note {
		t.Fatalf("customer sees %+v", seen.Prescription)
	}

	second := upload()
	must(nil, svc.AttachPrescription(ctx, o.ID, second.ID))
	queue, err := prescriptionSvc.ListPendingReview(ctx, biz)
	must(queue, err)
	found := false
	for _, p := range queue {
		if p.ID == second.ID && p.Order != nil && p.Order.Reference == o.Reference && len(p.Order.Items) == 1 {
			found = true
		}
	}
	if !found {
		t.Fatal("the pharmacist's queue does not show the order")
	}
	if _, err := prescriptionSvc.Review(ctx, biz, second.ID, staffUserID, "APPROVED", nil); err == nil {
		t.Fatal("approved without the doctor's details")
	}
	today, past := time.Now(), time.Now().AddDate(0, 0, -3)
	if _, err := prescriptionSvc.ReviewWithPrescriber(ctx, biz, second.ID, staffUserID, "APPROVED", nil,
		prescriptions.Prescriber{DoctorName: "Dr T", DoctorRegNo: "R1", IssuedOn: &past, ValidUntil: &past}); err == nil {
		t.Fatal("an expired prescription was approved")
	}
	must(prescriptionSvc.ReviewWithPrescriber(ctx, biz, second.ID, staffUserID, "APPROVED", nil,
		prescriptions.Prescriber{DoctorName: "Dr T", DoctorRegNo: "R1", IssuedOn: &today}))
	if err := svc.AttachPrescription(ctx, o.ID, first.ID); err == nil {
		t.Fatal("an approved prescription was swapped for another file")
	}
	must(svc.ConfirmWhatsApp(ctx, rec, biz, o.ID, staffUserID))
	must(svc.UpdateStatus(ctx, rec, biz, o.ID, orders.StatusPaymentPending, "", staffUserID))

	// Approval withdrawn before dispatch stops the order again.
	must(prescriptionSvc.Review(ctx, biz, second.ID, staffUserID, "REJECTED", nil))
	if _, err := svc.UpdateStatus(ctx, rec, biz, o.ID, orders.StatusPaid, "", staffUserID); err == nil {
		t.Fatal("order went ahead after the approval was withdrawn")
	}
}
