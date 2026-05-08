# Contract Actions

Infra normal contracts currently expose four public product actions.

## `anchor`

Infra accepted an archive contract anchor under a declared namespace and
lifecycle.

Publicly useful for:

- showing that a storage obligation was admitted;
- linking a writer contract to an Infra receipt;
- anchoring later retention or delivery references.

## `retention`

Infra recorded a retention proof result for previously admitted work.

Publicly useful for:

- showing that retained-state checks were recorded;
- separating retention status from downstream interpretation;
- keeping proof records bounded to the admitted namespace.

## `query`

Infra recorded delivery for a bounded retrieval session.

Publicly useful for:

- showing that a query session had a delivery receipt;
- giving a writer or downstream chain a receipt to review;
- separating delivery from downstream state changes.

## `proof`

Infra recorded an availability proof result over supplied evidence.

Publicly useful for:

- showing that a proof result exists;
- giving downstream systems a review surface;
- keeping proof result meaning inside local policy.

## Public Rule

A product action can prove that Infra recorded a bounded event. It does not
prove the source fact is true and does not bypass downstream policy.
