// Package verification exposes the public Infra hook contract.
//
// This package is intentionally type-only. It gives host chains and reviewers
// the packet and lifecycle shapes needed to discuss integration without
// publishing Infra verifier internals, private evaluation logic, duplicate
// handling, or production operating rules.
package verification

const RiskPacketVersion = "infra-risk-result.v1"

// ServiceTier is an opt-in service lane named by the host contract.
// Public material should not infer pricing, rewards, allocation, or entitlement
// beyond the explicit service authorization fields in a host integration.
type ServiceTier string

const (
	ServiceTierObserve  ServiceTier = "observe"
	ServiceTierStandard ServiceTier = "standard"
	ServiceTierReview   ServiceTier = "review"
)

// RiskLane is the public result class returned to a host chain.
// The lane is evidence for host-local policy; it is not a cross-chain command.
type RiskLane string

const (
	LaneObserve    RiskLane = "observe"
	LaneReview     RiskLane = "review"
	LaneHardSignal RiskLane = "hard_signal"
)

// RecommendedAction is advisory. A host chain must apply its own published
// policy before changing settlement, access, challenge, or governance state.
type RecommendedAction string

const (
	ActionRecord           RecommendedAction = "record"
	ActionRequestReview    RecommendedAction = "request_review"
	ActionOpenChallenge    RecommendedAction = "open_challenge"
	ActionHostPolicyReview RecommendedAction = "host_policy_review"
)

// ConsequenceScope bounds where a host may use a packet.
type ConsequenceScope string

const (
	ScopeContractOnly         ConsequenceScope = "contract_only"
	ScopeProviderLocal        ConsequenceScope = "provider_local"
	ScopeNamespaceLocal       ConsequenceScope = "namespace_local"
	ScopeGovernanceReviewOnly ConsequenceScope = "governance_review_only"
)

// ContractWorkRef identifies opted-in work that a host chain wants Infra to
// assess. It is a routing and authorization envelope, not a detector input.
type ContractWorkRef struct {
	HostChainID       string      `json:"host_chain_id"`
	SourceChainID     string      `json:"source_chain_id"`
	ContractID        string      `json:"contract_id"`
	WorkID            string      `json:"work_id"`
	ProviderID        string      `json:"provider_id,omitempty"`
	ContractHolderID  string      `json:"contract_holder_id,omitempty"`
	Namespace         string      `json:"namespace"`
	SchemaID          string      `json:"schema_id,omitempty"`
	RiskServiceOptIn  bool        `json:"risk_service_opt_in"`
	EntitlementID     string      `json:"entitlement_id,omitempty"`
	ServiceTier       ServiceTier `json:"service_tier,omitempty"`
	ReturnRoute       string      `json:"return_route,omitempty"`
	ChallengePolicyID string      `json:"challenge_policy_id,omitempty"`
}

// SourceProofRef is the public source-chain proof envelope. Production hosts
// must verify the proof according to their own chain and finality rules.
type SourceProofRef struct {
	ChainID           string `json:"chain_id,omitempty"`
	Height            int64  `json:"height,omitempty"`
	TxHash            string `json:"tx_hash,omitempty"`
	EventHash         string `json:"event_hash,omitempty"`
	MessageCommitment string `json:"message_commitment,omitempty"`
	FinalityStatus    string `json:"finality_status,omitempty"`
}

// RiskResultPacket is the compact public packet returned to the host chain.
// It carries commitments and reason labels only. Raw evidence and private
// evaluation detail are deliberately excluded.
type RiskResultPacket struct {
	PacketVersion string `json:"packet_version"`

	SourceChainID string `json:"source_chain_id"`
	HostChainID   string `json:"host_chain_id"`
	ReturnRoute   string `json:"return_route,omitempty"`

	ContractID       string      `json:"contract_id"`
	WorkID           string      `json:"work_id"`
	ProviderID       string      `json:"provider_id,omitempty"`
	ContractHolderID string      `json:"contract_holder_id,omitempty"`
	EntitlementID    string      `json:"entitlement_id,omitempty"`
	ServiceTier      ServiceTier `json:"service_tier,omitempty"`
	Namespace        string      `json:"namespace"`
	SchemaID         string      `json:"schema_id,omitempty"`

	PayloadHash      string `json:"payload_hash,omitempty"`
	ResultCommitment string `json:"result_commitment,omitempty"`
	EvidenceRoot     string `json:"evidence_root,omitempty"`

	AttestationID string `json:"attestation_id"`
	VerifierSetID string `json:"verifier_set_id,omitempty"`
	VerifierLabel string `json:"verifier_label,omitempty"`

	RiskLane          RiskLane          `json:"risk_lane"`
	ReasonCodes       []string          `json:"reason_codes,omitempty"`
	RecommendedAction RecommendedAction `json:"recommended_action,omitempty"`
	ConsequenceScope  ConsequenceScope  `json:"consequence_scope"`

	InfraHeight       int64 `json:"infra_height,omitempty"`
	SourceHeight      int64 `json:"source_height,omitempty"`
	CreatedAtUnix     int64 `json:"created_at_unix,omitempty"`
	ChallengeDeadline int64 `json:"challenge_deadline,omitempty"`
	ExpiryHeight      int64 `json:"expiry_height,omitempty"`

	AttestationHash string            `json:"attestation_hash,omitempty"`
	PacketHash      string            `json:"packet_hash,omitempty"`
	Signatures      []PacketSignature `json:"signatures,omitempty"`
}

// PacketSignature is a public signature envelope. Signature generation and
// verifier-set governance are intentionally outside this package.
type PacketSignature struct {
	SignerID  string `json:"signer_id"`
	Algorithm string `json:"algorithm"`
	PublicKey string `json:"public_key,omitempty"`
	Signature string `json:"signature"`
}

// RiskResultAck is sent by the host chain after it accepts, rejects, or routes
// a packet through host-local review.
type RiskResultAck struct {
	HostChainID   string `json:"host_chain_id"`
	ContractID    string `json:"contract_id"`
	WorkID        string `json:"work_id"`
	AttestationID string `json:"attestation_id"`
	AckStatus     string `json:"ack_status"`
	AppliedAction string `json:"applied_action,omitempty"`
	HostHeight    int64  `json:"host_height,omitempty"`
	Reason        string `json:"reason,omitempty"`
}

const (
	AckAccepted      = "accepted"
	AckRejected      = "rejected"
	AckDuplicate     = "duplicate"
	AckExpired       = "expired"
	AckReviewOpened  = "review_opened"
	AckPolicyApplied = "policy_applied"
)

// ChallengeRef names a host-local challenge without exposing Infra evidence
// files, detector internals, or review procedure.
type ChallengeRef struct {
	ChallengeID   string `json:"challenge_id"`
	HostChainID   string `json:"host_chain_id"`
	ContractID    string `json:"contract_id"`
	WorkID        string `json:"work_id"`
	AttestationID string `json:"attestation_id"`
	Status        string `json:"status"`
	OpenedAtUnix  int64  `json:"opened_at_unix,omitempty"`
	ClosedAtUnix  int64  `json:"closed_at_unix,omitempty"`
}

// HostFinalOutcome is the public closeout envelope returned to Infra after the
// host chain resolves its own review, challenge, or governance path.
type HostFinalOutcome struct {
	HostChainID   string `json:"host_chain_id"`
	ContractID    string `json:"contract_id"`
	WorkID        string `json:"work_id"`
	AttestationID string `json:"attestation_id"`
	Outcome       string `json:"outcome"`
	HostHeight    int64  `json:"host_height,omitempty"`
	OutcomeHash   string `json:"outcome_hash,omitempty"`
}
