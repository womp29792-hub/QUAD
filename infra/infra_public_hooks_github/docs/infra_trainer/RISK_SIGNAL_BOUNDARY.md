# Redacted Risk-Signal Boundary

This note replaces method-level signal documentation in the public package.

Infra may return a compact risk label for opted-in contract work. The public
contract only exposes the packet fields needed for a host chain to route,
verify, acknowledge, challenge, or reject that packet.

## Publicly Visible

- contract and work identifiers;
- host/source chain identifiers;
- source proof envelope names;
- packet and acknowledgement shape;
- consequence scope;
- reason-code labels suitable for review.

## Deliberately Not Public

- private evaluation methods;
- calibration rules;
- duplicate-handling internals;
- private evidence collection procedure;
- operator procedure;
- production infrastructure layout.

The absence of those details is intentional. Public integrators need the
boundary contract, not the internal machinery.
