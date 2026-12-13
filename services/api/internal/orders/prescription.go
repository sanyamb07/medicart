package orders

import (
	"context"
	"fmt"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// PrescriptionSummary is what the customer and staff see on an order. The file
// itself is only reachable through the pharmacist's signed link.
type PrescriptionSummary struct {
	ID     string  `json:"id"`
	Status string  `json:"status"`
	Note   *string `json:"note"` // the pharmacist's latest note, written for the customer
}

// needsApprovedRx lists every status that means "this order is going ahead".
// An order with prescription medicines enters none of them without a
// prescription a pharmacist has approved.
var needsApprovedRx = map[string]bool{
	StatusAwaitingPayment: true, StatusPaymentPending: true, StatusPaid: true, StatusProcessing: true,
	StatusReadyForDispatch: true, StatusShipped: true, StatusDelivered: true,
}

func requireApprovedRx(ctx context.Context, q db.Querier, orderID, to string) error {
	if !needsApprovedRx[to] {
		return nil
	}
	var ok bool
	if err := q.QueryRow(ctx, `
		SELECT NOT o.requires_prescription
		    OR COALESCE(p.status = 'APPROVED' AND (p.valid_until IS NULL OR p.valid_until >= CURRENT_DATE), FALSE)
		  FROM orders o LEFT JOIN prescriptions p ON p.id = o.prescription_id
		 WHERE o.id = $1`, orderID).Scan(&ok); err != nil {
		return fmt.Errorf("check prescription: %w", err)
	}
	if !ok {
		return httpx.ErrConflict.WithMessage("A pharmacist must approve this order's prescription first.")
	}
	return nil
}

// PrescriptionTarget returns the customer and business an upload for this
// order belongs to, or an error when the order is not waiting for one.
func (s *Service) PrescriptionTarget(ctx context.Context, orderID string) (customerID, businessID string, err error) {
	err = s.pool.QueryRow(ctx, `
		SELECT o.customer_id::text, o.business_id::text
		  FROM orders o LEFT JOIN prescriptions p ON p.id = o.prescription_id
		 WHERE o.id = $1 AND o.requires_prescription
		   AND o.status IN ('AWAITING_CUSTOMER_CONFIRMATION', 'AWAITING_PRESCRIPTION_REVIEW')
		   AND COALESCE(p.status, '') <> 'APPROVED'`, orderID).Scan(&customerID, &businessID)
	if db.IsNoRows(err) {
		return "", "", httpx.ErrConflict.WithMessage("This order is not waiting for a prescription.")
	}
	return customerID, businessID, err
}

// AttachPrescription links an uploaded prescription to the order and sends the
// order to the pharmacist. A newer upload replaces one that was not approved.
func (s *Service) AttachPrescription(ctx context.Context, orderID, prescriptionID string) error {
	return s.pool.InTx(ctx, func(q db.Querier) error {
		var status string
		var rx bool
		var oldID, oldStatus *string
		if err := q.QueryRow(ctx, `
			SELECT o.status, o.requires_prescription, p.id::text, p.status
			  FROM orders o LEFT JOIN prescriptions p ON p.id = o.prescription_id
			 WHERE o.id = $1 FOR UPDATE OF o`, orderID).Scan(&status, &rx, &oldID, &oldStatus); err != nil {
			return fmt.Errorf("lock order: %w", err)
		}
		if !rx || (status != StatusAwaitingCustomerConfirmation && status != StatusAwaitingPrescriptionReview) ||
			(oldStatus != nil && *oldStatus == "APPROVED") {
			return httpx.ErrConflict.WithMessage("This order is not waiting for a prescription.")
		}
		tag, err := q.Exec(ctx, `
			UPDATE orders o SET prescription_id = p.id, status = $3
			  FROM prescriptions p
			 WHERE o.id = $1 AND p.id = $2 AND p.customer_id = o.customer_id AND p.business_id = o.business_id`,
			orderID, prescriptionID, StatusAwaitingPrescriptionReview)
		if err != nil {
			return fmt.Errorf("attach prescription: %w", err)
		}
		if tag.RowsAffected() == 0 {
			return httpx.ErrForbidden
		}
		if oldID != nil {
			// Keep the replaced file on record but out of the review queue.
			if _, err := q.Exec(ctx, `UPDATE prescriptions SET status = 'EXPIRED' WHERE id = $1 AND status = 'PENDING_REVIEW'`, *oldID); err != nil {
				return fmt.Errorf("retire old prescription: %w", err)
			}
		}
		return insertHistory(ctx, q, orderID, status, StatusAwaitingPrescriptionReview, "prescription uploaded", "customer", nil)
	})
}

func (s *Service) attachPrescription(ctx context.Context, o *Order) error {
	if !o.RequiresPrescription {
		return nil
	}
	var p PrescriptionSummary
	err := s.pool.QueryRow(ctx, `
		SELECT p.id::text, p.status,
		       (SELECT r.notes FROM prescription_reviews r WHERE r.prescription_id = p.id ORDER BY r.reviewed_at DESC LIMIT 1)
		  FROM orders o JOIN prescriptions p ON p.id = o.prescription_id
		 WHERE o.id = $1`, o.ID).Scan(&p.ID, &p.Status, &p.Note)
	if db.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("load prescription: %w", err)
	}
	o.Prescription = &p
	return nil
}
