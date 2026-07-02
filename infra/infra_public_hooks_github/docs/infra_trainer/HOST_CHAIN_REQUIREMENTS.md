# Host Chain Requirements

A host chain should not consume Infra packets blindly.

## Minimum Checklist

- Publish the host chain identifier used by the integration.
- Maintain a local registry of opted-in contracts.
- Bind every packet to a known contract and work identifier.
- Verify source proof according to host-chain rules.
- Verify packet signatures or accepted verifier labels.
- Reject stale, duplicate, or unrouteable packets.
- Keep local policy outside Infra.
- Provide a challenge or review route.
- Return acknowledgement and final outcome records.
- Keep non-participating contracts outside the integration.

## Public Safety Rule

Infra evidence is advisory until the host chain verifies it and applies its own
published policy. A public packet should not be treated as a universal command.

## Claims A Host Should Avoid

Do not claim that the hook creates rewards, allocations, custody, automatic
penalties, cross-chain enforcement, or universal judgement. The public hook only
names a bounded evidence-return path.
