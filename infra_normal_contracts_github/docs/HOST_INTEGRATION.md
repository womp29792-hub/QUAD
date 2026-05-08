# Host Integration Checklist

External writers and downstream chains should treat Infra normal contracts as
receipt surfaces.

## Minimum Review Checklist

- Know which product action is being used.
- Bind the receipt to a known writer and namespace.
- Check the state root and worldview identifier.
- Check the receipt limitations.
- Decide locally whether the receipt is sufficient.
- Keep downstream execution under downstream policy.
- Keep non-participating work outside the integration.

## Recommended Public Language

Use:

```text
Infra recorded a bounded product receipt.
The downstream chain decides what that receipt means locally.
```

Avoid claiming that a receipt gives Infra authority over another chain.
