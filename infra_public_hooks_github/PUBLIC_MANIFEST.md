# Public Manifest

This package is a redacted public hook reference for Infra contract-work
integration. It keeps the public packet boundary visible while withholding
implementation logic that a reviewer or host integrator does not need.

## Documentation

- `README.md` - public front door and exclusion boundary.
- `docs/infra_trainer/README.md` - overview of the opt-in hook lifecycle.
- `docs/infra_trainer/CONTRACT_WORK.md` - public contract-work boundary.
- `docs/infra_trainer/OPT_IN_SERVICE.md` - opt-in and entitlement obligations.
- `docs/infra_trainer/RISK_RETURN_PATH.md` - host return packet lifecycle.
- `docs/infra_trainer/HOST_CHAIN_REQUIREMENTS.md` - host-chain checklist.
- `docs/infra_trainer/ADJUDICATION_LOOP.md` - public challenge/outcome shape.
- `docs/infra_trainer/RISK_SIGNAL_BOUNDARY.md` - redacted signal-boundary note.

## SDK Surface

- `sdk/verification/public_contract.go` - type-only public packet, acknowledgement,
  challenge-reference, and final-outcome envelopes.
- `sdk/verification/README.md` - public SDK boundary and non-goals.

## Redacted From This Package

- private verifier implementation logic;
- private evaluation methods and calibration rules;
- duplicate-handling internals or pattern analysis;
- private evidence collection and operator procedure;
- production infrastructure details;
- custody, settlement, treasury, governance, market, or enforcement logic.

## Boundary

Infra can return evidence for opted-in contract work. A host chain must verify
the packet, bind it to local work, and apply its own published policy. The
public hook package is not an Infra node, automatic enforcement engine, reward
system, or global judgement system.
