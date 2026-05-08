# Infra Normal Contracts

This repository is the public reference surface for Infra's normal product
contracts.

Normal contracts are the non-risk product path: archive anchors, retention
proof records, query delivery receipts, and availability proof records. They
describe what Infra can publicly record for bounded work without exposing
private chain logic or operational procedure.

Short version:

```text
Infra records bounded product receipts.
External writers receive public receipt envelopes.
Downstream chains decide what those receipts mean under their own policy.
```

## What This Is

- a public contract vocabulary for Infra product work;
- a type-only Go package for action names, receipt envelopes, payment admission
  references, and downstream trust boundaries;
- JSON schemas and examples for public review;
- documentation for host and writer integrations.

## What This Is Not

This is not a full Infra node, wallet, claim surface, custody surface,
settlement engine, governance system, private verifier release, or runbook.

## Public Contract Actions

| Action | Public meaning |
|---|---|
| `anchor` | Infra accepted an archive contract anchor under a declared namespace and lifecycle. |
| `retention` | Infra recorded a retention proof result for previously admitted work. |
| `query` | Infra recorded delivery for a bounded retrieval session. |
| `proof` | Infra recorded an availability proof result over supplied evidence. |

## Public Boundary

Infra receipts can show that a bounded product event was recorded. They do not
prove the source fact is true, do not bypass downstream policy, and do not give
another chain execution authority.

## Start Here

- `PUBLIC_MANIFEST.md`
- `docs/CONTRACT_ACTIONS.md`
- `docs/RECEIPT_BOUNDARY.md`
- `docs/HOST_INTEGRATION.md`
- `sdk/contracts/README.md`

## Local Check

```bash
go test ./...
```

The module path in `go.mod` is intentionally local until the package is
published under a final repository path.
