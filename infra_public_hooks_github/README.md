# Infra Public Hooks

This package is the public reference surface for Infra contract-work hooks.
It is meant to show the boundary between Infra and a host chain without
publishing Infra's private verification logic.

Short version:

```text
Infra returns evidence, not authority.
Host chains verify the packet and apply their own local policy.
Non-participating chains and contracts are outside the hook boundary.
```

## What This Is

- a public description of the opt-in contract-work boundary;
- a type-only Go package showing packet and acknowledgement shapes;
- a host-chain checklist for integration review;
- a redacted public reference, not the Infra engine.

## What This Is Not

This package is not a full Infra node, provider backend, private verifier
release, value-access program, custody system, settlement engine, governance
authority, or global accusation feed.

## What Is Public Here

- contract/work identifiers needed for routing;
- source proof envelope names;
- risk result packet shape;
- acknowledgement and final-outcome envelope shape;
- challenge/reference lifecycle names;
- host-chain responsibilities.

## What Is Deliberately Redacted

The package does not publish private evaluation methods, calibration rules,
duplicate-handling logic, operator procedure, evidence collection methods, or
production deployment details.

Public reviewers need to know what a host chain receives and what a host chain
must verify. They do not need Infra's internal reasoning machinery.

## Start Here

- `PUBLIC_MANIFEST.md`
- `docs/infra_trainer/README.md`
- `docs/infra_trainer/HOST_CHAIN_REQUIREMENTS.md`
- `sdk/verification/README.md`

## Local Check

```bash
go test ./...
```

The module path in `go.mod` is intentionally local. Change it only when the
package is published under a final repository path.
