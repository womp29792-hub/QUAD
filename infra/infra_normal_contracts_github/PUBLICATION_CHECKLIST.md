# Publication Checklist

Before publishing this package to GitHub:

- Confirm the repository name and final module path.
- Add the intended license.
- Confirm the official public contact path.
- Confirm that examples remain placeholder-only.
- Do not add production routes, ports, credentials, deployment notes, or private
  chain code.
- Run:

```bash
go test ./...
```

This package should remain a public normal-contract reference, not an
operational copy of Infra.
