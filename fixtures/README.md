# Slice 1 Git fixture

`checkout-platform.bundle` is a deterministic, read-only Git bundle containing the fixture pull request Base and Head commits. `valid.reviewstack` contains three sequential patches that reproduce the Head tree, and `repository.json` records the expected identities.

Regenerate all three files with:

```powershell
npm run fixture:build
```

The generator fixes author, committer, and timestamps so the Git object IDs are reproducible. Generated files are test/demo data only and contain no credentials or external source.
