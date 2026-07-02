# Contract Work Boundary

Infra hooks are for contract-bound work that has opted into an Infra review
service. They are not a general scanner and not a public accusation feed.

## Required Public Shape

An integration should be able to name:

- host chain;
- source chain;
- contract identifier;
- work identifier;
- namespace or schema;
- provider identifier when the host exposes one;
- opt-in record;
- service authorization;
- return route;
- challenge or review policy.

## Scope Rule

Infra evidence should only be used inside the scope named by the host contract.
The public packet carries a consequence scope so the host can prevent a packet
from spreading into unrelated work, unrelated namespaces, or unrelated chains.

## Non-Participants

Contracts and chains that have not opted in are outside this hook. They are not
scanned, judged, ranked, or affected by this public package.

## Public Claim Limit

A live integration should only claim production use after it publicly shows:

- host-side packet consumption;
- acknowledgement handling;
- challenge or review routing;
- final-outcome return handling;
- local policy boundaries.

Until then, this package should be described as a public reference surface.
