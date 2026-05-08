# Receipt Boundary

Infra normal contracts produce public receipt envelopes.

Receipts are useful because they let another system inspect what Infra recorded
without receiving Infra's private execution machinery.

## A Receipt May Show

- receipt identifier;
- writer identifier;
- namespace;
- action;
- subject identifier;
- optional contract/session/proof references;
- state root;
- worldview identifier;
- trust boundary;
- limitations.

## A Receipt Does Not Prove

- source-fact truth;
- permanence beyond declared retention terms;
- uniqueness outside the admitted namespace;
- authority to bypass downstream chain policy;
- custody, settlement, governance, or market execution.

## Downstream Rule

Downstream chains may read an Infra receipt. They must still decide locally
whether that receipt is sufficient for their own state transition, review path,
or governance process.
