# Risk Return Path

The public return path is the lifecycle of a compact Infra result packet after
it leaves Infra and reaches a host chain.

```text
Infra result packet
host verifies packet shape and source
host binds packet to local opted-in work
host applies local policy
host sends acknowledgement
host later sends final outcome when applicable
```

## Packet Contents

The packet can carry:

- chain and route identifiers;
- contract and work identifiers;
- commitment hashes;
- result lane;
- reason labels;
- consequence scope;
- timing fields;
- signature envelopes.

## Packet Exclusions

The packet should not carry private evaluation internals, raw evidence by
default, infrastructure layout, or host settlement logic.

## Host Acknowledgement

Acknowledgements let Infra know whether a host accepted, rejected, expired,
duplicated, routed for review, or applied local policy to a packet.

Acknowledgement is not proof of economic value, allocation, or entitlement.
