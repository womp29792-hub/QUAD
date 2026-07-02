# Verification SDK

This directory is the public type contract for Infra hook packets.

It intentionally contains packet shapes, acknowledgement shapes, and lifecycle
names only. It does not contain private verifier logic, calibration policy,
duplicate-handling methods, evidence collection procedure, or host-chain
enforcement code.

Use it to understand:

- what an Infra result packet can name;
- what a host chain should bind the packet to;
- what an acknowledgement or final outcome looks like;
- where consequence scope is carried.

Do not treat this package as a production verifier. A host chain still needs
its own work registry, verifier registry, replay protection, local policy,
challenge route, and final-outcome return path.
