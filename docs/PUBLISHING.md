# Publish to the VS Extension Marketplace

How to ship a release of **Git Easy Context Operations** to the
[Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=luncat8.git-easy-context-operations).

Everything here is manual: CI (`.github/workflows/ci.yml`) only type-checks,
tests and *packages* the extension - it never publishes. You publish from your
machine with `vsce` (the `@vscode/vsce` dev dependency) or by uploading the
`.vsix` in the browser.

## Identity (do not change these)

| Field | Value |
|-------|-------|
| Publisher ID | `luncat8` |
| Extension name | `git-easy-context-operations` |
| Marketplace item | `luncat8.git-easy-context-operations` |
| Repository | https://github.com/luncat8/git-easy-context-operations |
| License | MIT |

The publisher ID in `package.json` (`"publisher": "luncat8"`) must match the
publisher you sign in with, or `vsce` refuses with `403`.

## Which build gets published

Build both flavors with `python3 build.py` (see [BUILD.md](BUILD.md)), then
publish **only** the Marketplace-safe one:

| Artifact | Publish? |
|----------|----------|
| `dist/git-easy-context-operations-<version>.vsix` | **Yes** - this is the release. |
| `dist/git-easy-context-operations-<version>+graph.vsix` | **No** - it declares the proposed `contribSourceControlHistoryItemMenu` API, which the Marketplace rejects. Ship it via a GitHub release instead. |

`npm run package` builds just the publishable flavor. `+graph` is the same
version string with a `+graph` suffix so VS Code asks for the reload that makes
an installed build actually run.

## 1. Bump the version first

The Marketplace treats a re-upload of the **same** version as a no-op, so a new
release needs a new number. Update all of these to the same value:

- `package.json` → `"version"`
- `package-lock.json` → the top-level `"version"` (two places)
- `README.md`, `AGENTS.md`, `CHANGELOG.md` → every `...-<version>.vsix` reference
- add a `CHANGELOG.md` entry for the release

Current version: `0.4.43`. Rules for the `+graph` suffix live in
[AGENTS.md](../AGENTS.md) - never let the publishable and `+graph` builds share
a version string.

## 2. Build the publishable VSIX

```bash
npm ci
npm test                 # headless suite
npm run package          # -> dist/git-easy-context-operations-<version>.vsix
```

`npm run package` runs `vsce package` and writes the `.vsix` to `dist/`. Verify
`package.json` has **no** `enabledApiProposals` before publishing (the CI job
enforces this; locally run `npm run graph-menu:off` if the graph flavor left it
set).

## 3. Get a Personal Access Token (PAT)

Publishing through `vsce` authenticates with a **Personal Access Token** from
the Marketplace, not your GitHub token.

1. Open <https://marketplace.visualstudio.com/manage> and sign in with the
   account that owns the `luncat8` publisher.
2. In the **Personal Access Tokens** section, click **New Token**.
3. Set:
   - **Organization**: `Marketplace` (the publisher org shown on that page).
   - **Expiration**: pick a date - the token stops working after it.
   - **Scopes**: `Marketplace` → **Manage** (this is what allows publishing).
4. **Copy the token now** - it is shown only once. If you lose it, revoke it and
   create a new one.

Treat the token like a password. Never commit it. Keep it in a password manager
or your shell profile, e.g. `export VSCE_PAT=...` (do **not** put that line in a
tracked file).

## 4. Publish

Either log in once (the token is stored in your OS keychain) or pass it per
command.

Log in once, then publish:

```bash
npx vsce login luncat8            # paste the PAT when prompted
npx vsce publish --packagePath dist/git-easy-context-operations-<version>.vsix
```

Or pass the token directly (no stored login):

```bash
npx vsce publish -p "$VSCE_PAT" \
  --packagePath dist/git-easy-context-operations-<version>.vsix
# or
VSCE_PAT=... npx vsce publish --packagePath dist/git-easy-context-operations-<version>.vsix
```

`vsce` prints the Marketplace URL when it succeeds. Publishing is usually live
within a few minutes.

### No-token alternative: upload in the browser

If you cannot/don't want to mint a PAT, upload the `.vsix` by hand at
<https://marketplace.visualstudio.com/manage> → your publisher → **New
extension** → **Visual Studio Code** → drag the publishable `.vsix`. Same
result, no token, but you must be signed in as the publisher.

## 5. Verify the release

- Confirm the new version shows on the [Marketplace listing](https://marketplace.visualstudio.com/items?itemName=luncat8.git-easy-context-operations).
- Install it in a clean VS Code (`Extensions: Install from VSIX...` against the
  same `.vsix`, or search the Marketplace) and check the version in the
  Extensions view.
- Optionally attach both `.vsix` files (publishable **and** `+graph`) to a
  GitHub release so the experimental graph flavor is downloadable.

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `403` / `Publisher ... not found` | PAT belongs to a different publisher, or `package.json` `publisher` ≠ the one you logged in as. Re-login as `luncat8`. |
| `Token is invalid / expired` | Regenerate the PAT (step 3) and update `VSCE_PAT` / re-login. |
| Re-upload "succeeds" but listing shows the old version | You published the same version again. Bump the version (step 1) and rebuild. |
| `Make sure to edit the README.md file before you package or publish` | Cosmetic warning from `vsce` - the README is fine, ignore it. |
| Marketplace rejects the manifest | You tried to publish the `+graph` build. Publish the plain `<version>.vsix`. |
| Install completes but no reload button | Version string collision - see [vscode-same-version-vsix.md](vscode-same-version-vsix.md). |

## Related docs

- [BUILD.md](BUILD.md) - building both flavors.
- [vscode-same-version-vsix.md](vscode-same-version-vsix.md) - why the graph build carries `+graph`.
- [DETAILS.md](DETAILS.md) § "Release channels" - the two-channel policy.