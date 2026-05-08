# Challenge And Outcome Loop

The public hook includes a challenge and final-outcome shape so a host chain can
close the loop after receiving an Infra packet.

```text
packet received
host review or challenge opens
host resolves under local policy
host returns final outcome to Infra
```

## Public Fields

The public package names:

- challenge identifier;
- host chain;
- contract and work identifiers;
- attestation identifier;
- status;
- host height;
- final outcome hash.

## Redacted Fields

The package does not publish evidence files, private review procedure, operator
process, verifier internals, or evaluation methods.

## Rule

A packet is not a universal judgement. It is bounded evidence that a host chain
may accept, reject, challenge, or route through governance according to local
policy.
