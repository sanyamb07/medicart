package integration_test

import (
	"context"
	"errors"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/cart"
	"github.com/sanyam/medicart/services/api/internal/orderpolicy"
	"github.com/sanyam/medicart/services/api/internal/orders"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// Only listed products reach an order, and staff can take a WhatsApp order to
// PAID without any payment provider.
func TestLimitedOrderingAndManualPayment(t *testing.T) {
	ctx := context.Background()
	const sku = "LIM-OK-1"
	allowed := insertProduct(t, "Limited Device", sku, "limited-device", 1000, 1200, false)
	other := insertProduct(t, "Unlisted Item", "LIM-NO-1", "unlisted-item", 1000, 1200, false)
	insertBatch(t, allowed, 5, 400)
	insertBatch(t, other, 5, 400)
	svc := cart.NewService(pool)
	svc.SetOrderPolicy(orderpolicy.New([]string{sku}))
	cartID, _, err := svc.GetOrCreateGuestCart(ctx, tenancy.DefaultBusinessID, "")
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.AddItem(ctx, cartID, other, 1); !errors.Is(err, cart.ErrNotOrderable) {
		t.Fatalf("unlisted product: got %v", err)
	}
	if err := svc.AddItem(ctx, cartID, allowed, 1); err != nil {
		t.Fatal(err)
	}

	// A line that was in the cart before the list changed blocks checkout.
	svc.SetOrderPolicy(orderpolicy.New([]string{"SOMETHING-ELSE"}))
	sum, err := svc.Get(ctx, cartID)
	if err != nil || !sum.HasIssues || sum.Lines[0].IsActive {
		t.Fatalf("delisted line still orderable: %+v %v", sum, err)
	}
	limited := orders.NewService(pool, svc, shipSvc, false)
	in := orders.CreateInput{CartID: cartID, BusinessID: tenancy.DefaultBusinessID, RecipientName: "T", ContactMobile: "9876501234",
		AddressLine1: "1 Road", City: "Mumbai", State: "Maharashtra", PINCode: "400001"}
	if _, err := limited.Create(ctx, in); err == nil {
		t.Fatal("order with a delisted line was accepted")
	}

	svc.SetOrderPolicy(orderpolicy.New([]string{sku}))
	o, err := limited.Create(ctx, in)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := limited.ConfirmWhatsApp(ctx, rec, tenancy.DefaultBusinessID, o.ID, staffUserID); err != nil {
		t.Fatal(err)
	}
	for _, s := range []string{orders.StatusPaymentPending, orders.StatusPaid, orders.StatusProcessing} {
		if o, err = limited.UpdateStatus(ctx, rec, tenancy.DefaultBusinessID, o.ID, s, "payment received, recorded by staff", staffUserID); err != nil {
			t.Fatalf("%s: %v", s, err)
		}
	}
	if o.Status != orders.StatusProcessing {
		t.Fatalf("status %s", o.Status)
	}
}
