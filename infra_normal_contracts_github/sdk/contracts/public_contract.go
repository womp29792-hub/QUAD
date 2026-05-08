// Package contracts exposes the public Infra normal-contract vocabulary.
//
// The package is intentionally type-only. It lets external reviewers and
// integrators discuss normal product receipts without publishing Infra private
// chain internals, module wiring, storage layout, or production operating rules.
package contracts

// ProductAction names the public normal-contract action.
type ProductAction string

const (
	ProductActionAnchor    ProductAction = "anchor"
	ProductActionRetention ProductAction = "retention"
	ProductActionQuery     ProductAction = "query"
	ProductActionProof     ProductAction = "proof"
)

// ProductActionSpec describes a public product action without exposing the
// internal chain path that records it.
type ProductActionSpec struct {
	Action        ProductAction `json:"action"`
	Surface       string        `json:"surface"`
	ReceiptType   string        `json:"receipt_type"`
	Executable    bool          `json:"executable"`
	TrustBoundary string        `json:"trust_boundary"`
}

// ProductActions returns the public first-product action set.
func ProductActions() []ProductActionSpec {
	return []ProductActionSpec{
		{
			Action:        ProductActionAnchor,
			Surface:       "archive_contract",
			ReceiptType:   "archive_contract",
			Executable:    true,
			TrustBoundary: "Infra accepted an archive contract anchor under its declared namespace and lifecycle.",
		},
		{
			Action:        ProductActionRetention,
			Surface:       "retention_proof",
			ReceiptType:   "proof_result",
			Executable:    true,
			TrustBoundary: "Infra recorded a retention proof result for previously admitted work.",
		},
		{
			Action:        ProductActionQuery,
			Surface:       "retrieval_session",
			ReceiptType:   "delivery_receipt",
			Executable:    true,
			TrustBoundary: "Infra recorded byte delivery for a bounded retrieval session.",
		},
		{
			Action:        ProductActionProof,
			Surface:       "availability_proof",
			ReceiptType:   "proof_result",
			Executable:    true,
			TrustBoundary: "Infra recorded an availability proof result over supplied evidence.",
		},
	}
}

// ValidProductAction reports whether action is part of the public action set.
func ValidProductAction(action ProductAction) bool {
	for _, spec := range ProductActions() {
		if spec.Action == action {
			return true
		}
	}
	return false
}

// ExternalWriterReceipt is the public receipt envelope an external writer can
// use for review. It is a receipt shape, not execution authority.
type ExternalWriterReceipt struct {
	ReceiptID         string        `json:"receipt_id"`
	WriterID          string        `json:"writer_id"`
	NamespaceID       string        `json:"namespace_id"`
	Action            ProductAction `json:"action"`
	SubjectID         string        `json:"subject_id"`
	ContractID        string        `json:"contract_id,omitempty"`
	SessionID         string        `json:"session_id,omitempty"`
	DeliveryReceiptID string        `json:"delivery_receipt_id,omitempty"`
	ProofResultID     string        `json:"proof_result_id,omitempty"`
	SettlementRefID   string        `json:"settlement_ref_id,omitempty"`
	AuditSnapshotID   string        `json:"audit_snapshot_id,omitempty"`
	StateRoot         string        `json:"state_root"`
	WorldviewID       string        `json:"worldview_id"`
	TrustBoundary     string        `json:"trust_boundary"`
	Limitations       []string      `json:"limitations"`
}

// ReceiptLimitations names the public limits every external receipt should
// preserve.
func ReceiptLimitations() []string {
	return []string{
		"not source-fact verification",
		"not permanent beyond declared retention terms",
		"not uniqueness outside the admitted namespace",
		"not permission to bypass downstream chain policy",
	}
}

// PaymentAdmissionRef is a public reference envelope for a product payment
// admission. It names the admission; it does not execute custody or settlement.
type PaymentAdmissionRef struct {
	IntentID             string        `json:"intent_id"`
	WriterID             string        `json:"writer_id"`
	Action               ProductAction `json:"action"`
	WriterEconomyID      string        `json:"writer_economy_id"`
	InfraSettlementDenom string        `json:"infra_settlement_denom"`
	AmountMicros         int64         `json:"amount_micros"`
	WorldviewID          string        `json:"worldview_id"`
	ReasonTag            string        `json:"reason_tag"`
}

// PubliclyComplete reports whether the reference has the fields expected for
// public review. It does not prove that payment occurred.
func (p PaymentAdmissionRef) PubliclyComplete() bool {
	return p.IntentID != "" &&
		p.WriterID != "" &&
		ValidProductAction(p.Action) &&
		p.WriterEconomyID != "" &&
		p.InfraSettlementDenom != "" &&
		p.AmountMicros > 0 &&
		p.WorldviewID != "" &&
		p.ReasonTag != ""
}

// DownstreamTrustBoundary tells a downstream chain what it may read from an
// Infra receipt and what it must still decide locally.
type DownstreamTrustBoundary struct {
	Surface    string `json:"surface"`
	MayTrust   string `json:"may_trust"`
	MustDecide string `json:"must_decide"`
	MayExecute bool   `json:"may_execute"`
}

// DownstreamTrustBoundaries returns the public trust boundary for each normal
// product surface.
func DownstreamTrustBoundaries() []DownstreamTrustBoundary {
	return []DownstreamTrustBoundary{
		{
			Surface:    "archive_contract",
			MayTrust:   "Infra accepted a storage meaning and lifecycle obligation.",
			MustDecide: "Whether the writer's source fact is true or sufficient for the downstream chain.",
			MayExecute: false,
		},
		{
			Surface:    "delivery_receipt",
			MayTrust:   "Infra recorded byte delivery for a bounded query session.",
			MustDecide: "Whether the delivered data should alter downstream state.",
			MayExecute: false,
		},
		{
			Surface:    "proof_result",
			MayTrust:   "Infra recorded a proof result over supplied evidence.",
			MustDecide: "Whether the result satisfies downstream policy.",
			MayExecute: false,
		},
		{
			Surface:    "audit_snapshot",
			MayTrust:   "Infra summarized observer-only roots and flags.",
			MustDecide: "Whether governance, review, or external remediation should happen.",
			MayExecute: false,
		},
	}
}
