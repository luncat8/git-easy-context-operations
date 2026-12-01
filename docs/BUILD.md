# Build VSIX

```bash
python3 build.py
```

Output lands in `dist/`:

- `dist/git-easy-context-operations-<version>.vsix` (Marketplace-safe)
- `dist/git-easy-context-operations-<version>+graph.vsix` (Source Control Graph menus)

Install the graph build into VS Code:

```bash
code --install-extension dist/git-easy-context-operations-<version>+graph.vsix
```

Bump the version first in `package.json` and `package-lock.json`, update references in `README.md`, `AGENTS.md`, and `CHANGELOG.md`, then run the build.
