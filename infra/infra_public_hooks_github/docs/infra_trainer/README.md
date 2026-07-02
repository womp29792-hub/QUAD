# Infra Contract-Work Hooks

This directory explains the public hook boundary for Infra.

Infra can provide evidence about opted-in contract work. A host chain decides
what to do with that evidence under its own published policy.

## Public Boundary

```text
host contract opts in
host emits a work reference
Infra returns a compact result packet
host verifies the packet
host applies local policy
host returns acknowledgement or final outcome
```

The hook is deliberately narrow. It does not scan unrelated chains, judge
non-participating contracts, take custody, settle value, sell tokens, grant
allocations, or create automatic cross-chain enforcement.

## What A Host Chain Must Provide

- a local work registry;
- an opt-in record;
- an entitlement or service authorization record;
- accepted return routes;
- source proof verification;
- replay protection;
- local policy;
- challenge or review handling;
- final outcome return path.

## What Infra Returns

Infra returns a compact packet with identifiers, commitments, a result lane,
reason labels, consequence scope, timing fields, and signatures or signature
envelopes where applicable.

Infra does not publish private verifier logic in this package.

## Where To Read Next

- `CONTRACT_WORK.md`
- `OPT_IN_SERVICE.md`
- `RISK_RETURN_PATH.md`
- `HOST_CHAIN_REQUIREMENTS.md`
- `ADJUDICATION_LOOP.md`
- `RISK_SIGNAL_BOUNDARY.md`
