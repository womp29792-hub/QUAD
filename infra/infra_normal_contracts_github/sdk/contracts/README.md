# Contracts SDK

This directory contains a type-only Go reference for Infra normal contracts.

It intentionally exposes public names and envelopes only:

- product action names;
- action specs;
- external writer receipt shape;
- payment admission reference shape;
- downstream trust-boundary labels.

It does not contain private chain wiring, internal module calls, private storage
layout, settlement execution, or production operation code.
