# Opt-In Service Boundary

Infra hooks require explicit opt-in.

The public rule is simple:

```text
No opt-in, no host-bound Infra packet.
```

## Host Responsibility

A host chain should maintain its own record of:

- which contracts opted in;
- who is authorized to request the service;
- which return route is accepted;
- which verifier or review set is allowed;
- which challenge policy applies;
- when the authorization expires or changes.

## Infra Responsibility

Infra should only return packets that can be bound back to the host's local
opt-in and authorization records.

## Public Non-Goals

This opt-in service is not a value-access path, custody surface, governance
claim, or automatic right to host-chain action.
