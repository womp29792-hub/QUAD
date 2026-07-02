package contracts

import "testing"

func TestProductActionsArePublicAndBounded(t *testing.T) {
	seen := map[ProductAction]bool{}
	for _, spec := range ProductActions() {
		if spec.Action == "" || spec.Surface == "" || spec.ReceiptType == "" || spec.TrustBoundary == "" {
			t.Fatalf("product action spec should be explicit: %+v", spec)
		}
		if !spec.Executable {
			t.Fatalf("public product action should be executable: %+v", spec)
		}
		seen[spec.Action] = true
	}

	for _, action := range []ProductAction{ProductActionAnchor, ProductActionRetention, ProductActionQuery, ProductActionProof} {
		if !seen[action] || !ValidProductAction(action) {
			t.Fatalf("missing public product action %s", action)
		}
	}
}

func TestReceiptLimitationsStayPresent(t *testing.T) {
	limits := ReceiptLimitations()
	if len(limits) == 0 {
		t.Fatal("public receipts need explicit limitations")
	}
	for _, limit := range limits {
		if limit == "" {
			t.Fatalf("empty receipt limitation in %+v", limits)
		}
	}
}

func TestPaymentAdmissionRefIsReferenceOnly(t *testing.T) {
	ref := PaymentAdmissionRef{
		IntentID:             "intent-001",
		WriterID:             "writer-001",
		Action:               ProductActionAnchor,
		WriterEconomyID:      "external-writer",
		InfraSettlementDenom: "ubight",
		AmountMicros:         100,
		WorldviewID:          "wv-001",
		ReasonTag:            "product_admission",
	}
	if !ref.PubliclyComplete() {
		t.Fatalf("payment admission reference should be complete: %+v", ref)
	}
	ref.Action = "unknown"
	if ref.PubliclyComplete() {
		t.Fatalf("unknown public action should not be complete: %+v", ref)
	}
}

func TestDownstreamTrustBoundariesNeverExecute(t *testing.T) {
	for _, boundary := range DownstreamTrustBoundaries() {
		if boundary.Surface == "" || boundary.MayTrust == "" || boundary.MustDecide == "" {
			t.Fatalf("downstream boundary should be explicit: %+v", boundary)
		}
		if boundary.MayExecute {
			t.Fatalf("downstream boundary must not grant execution authority: %+v", boundary)
		}
	}
}
