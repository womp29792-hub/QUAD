# Public Manifest

This package is a public reference surface for Infra normal product contracts.
It contains only the vocabulary, envelopes, schemas, examples, and integration
boundaries needed for external review.

## Documentation

- `README.md` - public front door.
- `PUBLICATION_CHECKLIST.md` - final pre-publication checks.
- `SECURITY.md` - security and reporting boundary.
- `docs/CONTRACT_ACTIONS.md` - action vocabulary and public meanings.
- `docs/RECEIPT_BOUNDARY.md` - what Infra receipts do and do not prove.
- `docs/PAYMENT_ADMISSION.md` - public payment-admission reference boundary.
- `docs/HOST_INTEGRATION.md` - host/writer checklist.
- `docs/PUBLIC_EXCLUSIONS.md` - material deliberately left out.

## SDK Surface

- `sdk/contracts/public_contract.go` - type-only action, receipt, payment
  admission, and downstream trust-boundary envelopes.
- `sdk/contracts/README.md` - SDK boundary and non-goals.

## Schemas

- `schemas/product-action-spec.schema.json`
- `schemas/external-writer-receipt.schema.json`
- `schemas/payment-admission.schema.json`

## Examples

- `examples/product-actions.json`
- `examples/external-writer-receipt.example.json`
- `examples/payment-admission.example.json`

## Deliberately Excluded

- private chain code;
- internal wiring and module calls;
- private verifier logic;
- private evaluation settings;
- production routes, ports, credentials, or deployment procedure;
- custody, settlement, governance, market, or enforcement logic.

## Boundary

Normal contracts publish product receipt shapes. They do not publish Infra's
private execution machinery.
