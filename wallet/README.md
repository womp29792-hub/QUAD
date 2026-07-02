# QUAD Wallet — PUBLIC READ-ONLY copy

**This is the public, web-deployable, read-only copy. It stays read-only — forever.**

Rules for this copy:
- ❌ No keys, no mnemonics, no signing, no custody code. Ever.
- ✅ Balances, receive addresses, validator directory, stack surfaces — read-only only.
- This is the only copy that may be served from a public URL. A wallet at a URL that holds
  keys is the canonical drain vector; a read-only viewer is harmless.

Custody, signing, intents, fee routing, host-vault control, and the account-abstraction work
all live in the **working copy** (`../wallet`) and ship only as an installed native artifact
(Android / desktop / browser extension) with hardware-held keys — never on the open web.

## Run

```sh
npm install
npm run dev        # http://localhost:5180
npm run build      # dist/  ->  this is what deploys to the web
```

A read-only viewer for the QUAD stack — balances, receive addresses, and a validator
directory across QUAD / Infra / Bridge / Liquid. No custody.
