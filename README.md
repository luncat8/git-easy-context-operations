# Git Easy Context Operations

**To make context menu work in build-in graph - use -graph.vsix from github**.

Right-click a commit or a branch and do the git surgery that is awkward on the
command line - **rename** an old commit's message, **squash** commits,
**fast-forward `main`** onto it, **create / rename / delete** a branch, **force-push**
safely, automatically **remove** the branch names a fast-forward left behind, **remove** files that
exist only in old commits, or **apply a patch** at the base it actually belongs to (TODO investigate work across branches).

Every operation writes a recovery point first and can be undone. Works in VS Code
and VSCodium, no proposed API needed for the default install.

## Installation

![Install step 1](archive/1.webp)
![Install step 2](archive/2.webp)
![Install step 3](archive/3.webp)

![Screenshot](archive/screenshot.webp)

## What it does

- **Squash N commits** - combine any contiguous run into one. If the combined
  tree matches its base (for example, adding and then removing a file), the
  selected commits are removed instead of creating an empty commit. Local tags
  on the selected commits follow the replacement commit or base; tags on replayed
  commits follow their respective commits. Signed tags block the squash and
  existing remote tags are not updated automatically.
- **Reorder a commit in the list** - move one commit up or down the first-parent
  line (the default `-1` swaps it with the previous one); when files changed in
  between, the flow offers only the farthest safe shift next to *Cancel* -
  never an automatic move across a conflict. Local tags on rewritten commits move
  with them, and Undo restores both tags and branch. Annotated tags retain their
  metadata; signed tags block the reorder because they cannot retain a valid
  signature. Remove or replace them first, then re-sign. Remote tags are not
  updated automatically.
- **Change commit message** - rename, append, or search and replace in *any* commit's
  message, not just the last one.
- **Open a changed file for edit** - the changed-file rows of the built-in Source
  Control view open a diff (read-only by default); right-click one for
  **Open Source for Edit** to open the file itself in an editable editor tab.
- **Open the current version of a historical file** - right-click the tab/title
  of a read-only Git history or revision editor (or inside a diff) for
  **Open Current Version for Edit**. It opens the file's current working-tree
  version in an editable tab; no graph proposed API is needed.
- **Serve the current version with Live Server** - from the same caption,
  **Open Current Version with Live Server** hands that working-tree `.html` /
  `.htm` file to the separately installed
  [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)
  extension so it serves with live reload - no need to hunt the file down in the
  Explorer. If Live Server is missing, the command offers to open its page;

- **Fast-forward `main`** - onto any commit, with the old tip parked on a backup
  branch first. The default cleanup flow checks out `main` when the worktree is
  clean, reviews local/remote branch names made redundant by the move, and can
  publish `main` with a normal push before deleting selected remote duplicates.
  The plain **Move** option is still available when you want no cleanup.
- **Branch work** - create / rename / check out / delete, from a commit row or a
  branch row, including what should happen to the remote branch it tracks.
- **Remove redundant branches** - one click deletes the names whose every commit
  another branch, tag or remote already has, so no file and no diff changes.
- **Clean the whole graph** - finds every file that exists only in old commits,
  backs the repository up as a bundle and rewrites the history so they are gone.
- **Force push** - `--force-with-lease` by default, so a colleague's push is never
  overwritten silently.
- **Apply a patch at its proper base** - finds the commit the patch was made
  against and applies it there, on a new branch or in a separate worktree.
  The patch buttons lead our block in the view header (in the graph build's
  header they sit right after the built-in buttons, still first of ours,
  **Apply Patch Automatically** ahead of the interactive apply); they work
  on the whole repository, not on a clicked commit -
  including **Apply Patch Automatically**, which re-applies the patch file you
  used last time directly on the current branch when it fits HEAD. Set
  `geco.patchApplyMode` to `apply` to leave the result uncommitted. If it conflicts there, the command looks for a fitting base for a new
  branch or worktree. It reopens the file dialog if the remembered file is
  unusable, including when Git accepts it only in reverse at HEAD. A commit
  in history alone never blocks reapplying a reverted change.
- **Header history actions** - both headers share one order (after the
  header's original buttons): apply automatically, apply, fast-forward main,
  Squash, rename commit, rename branch, remove redundant, clean, undo,
  diagnose, link. On the stable view header the row-targeted four
  (**Fast-Forward Default Branch to Commit...**, **Squash with Previous
  Commits...**, **Rename Commit Message...**, **Rename Branch...**) open the
  same pickers as the Command Palette when no row is selected; the
  `+graph` header skips those four, because there they sit in the context
  menu of the very commit or branch instead. **Undo Last Operation** opens
  the newest-first undo list (the same list available from the palette).
- **Diagnose push / sync trouble** - one command that says why *Push* or *Sync* is
  refused (an unfinished merge, the same work committed twice under different
  hashes, a rewritten branch the remote still has, a stale `index.lock`, a missing
  upstream), warns that Sync merges the old history back in, and repairs what can
  be repaired. See [docs/STUCK-STATES.md](docs/STUCK-STATES.md).
- **Undo** - recovery refs under `refs/geco/`, backup branches and a journal of
  everything the extension did; **Undo Last Operation** rolls it back. By
  default (`geco.aggregateUndoLastOperation` on) it shows one item per user
  action and restores all of its checkpoints together (including squash plus
  its force-push follow-up, create plus checkout, or a fast-forward plus its
  cleanup). The detailed journal is still kept; turn the setting off for the
  original checkpoint-by-checkpoint undo. Entries written before action ids
  were introduced remain individual checkpoints. The journal lives in the
  shared Git directory at `geco/journal.json` (100 entries by default). Undo
  checks recorded local ref values in newest-first order; entries blocked by a
  changed ref are marked unavailable, not discarded. These checks cannot prove
  that remote or worktree steps will succeed, and some operations provide manual
  recovery instructions instead of automatic undo. Inspect **Backups & Undo**
  and the Git reflog before manually restoring anything.
- **Customize the context menus** - switch every menu item on/off from a native
  checkbox tree (`Git Easy Ops: Customize Context Menus...`).
- **Remember dialog answers (opt-in)** - with `geco.rememberDialogDecisions` on,
  eligible confirmations offer an "(always)" button and skip that one question
  next time; **Git Easy Ops: Manage Dialog Decisions...**
  shows every question's state, with per-row reset and clear-all. Undo and
  other non-repeatable questions can never be saved. By default the saved
  answers are shared across repositories **in the current workspace**
  (`geco.dialogDecisionScope: workspace`). Choose `global` to share a separate
  set of answers across project folders in the same VS Code profile, or
  `perRepository` for separate buckets within the workspace. Old `global` meant
  `workspace`: if explicitly configured before 0.4.40, change it to `workspace`
  to keep the old behavior. Existing workspace answers are not copied to the
  new global scope; enable them again deliberately. Decisions are not Settings
  Synced to other machines; remote extension hosts and profiles may have separate
  storage. Windows may hold stale state and concurrent saves can overwrite one
  another. **Git Easy Ops: Debug Saved Dialog Decisions** copies a report of the
  active storage and settings to the clipboard.
  `geco.rememberForceDialogDecisions` controls whether force push, diverged
  moves and unmerged-branch deletion also offer and use saved answers; it
  requires the master switch. Force-push modes remain separate. The patch file
  **Apply Patch Automatically** remembers remains workspace-scoped via `geco.lastPatchFileScope`.

- **Automatic force push with lease (opt-in)** — turn on
  `geco.autoForcePushWithLease` to push a rewritten tracked branch automatically
  after Rename Commit Message, Squash or Move Branch when a force push is
  needed. It uses the upstream SHA observed before the operation, never hard
  `--force`, and refuses to overwrite remote work missing from the original
  local branch. A failed push remains visible for review; Undo remains available.
  Clean History, other branches and tags still require manual handling.

## Where the menus are

Always available, in VS Code and VSCodium:

- **Source Control sidebar → "Git Easy Ops" → "Graph"** - the commit graph itself
  (lane art, ref badges, relative dates) with the full context menu on every row.
  Ctrl/Shift-click selects several commits for *Squash Selected Commits...*.
- **Changed files of the built-in Source Control view** - right-click a changed
  file row for **Open Source for Edit**, next to the built-in open actions.
- **Editor tabs / read-only Git revisions and diffs** - right-click the tab or
  title (where *Reopen Editor With...* lives), or inside the editor, for
  **Open Current Version for Edit**. The current editable file opens as a new
  pinned tab; the historical revision itself is never edited.
- **Built-in Source Control Graph** (+graph build) - right-click a commit and
  choose **Open Changed Files for Edit...**, then select current working-tree
  files. Files no longer present are omitted; no historical version is edited.
  VS Code does not expose the graph’s individual file-row menu to extensions.
- **Timeline view**, the **Source Control title / repository menu** (`···`), and the
  **Command Palette** (`Git Easy Ops: ...`).

The built-in **Source Control Graph** needs a proposed VS Code API
(`contribSourceControlHistoryItemMenu`), which a published extension cannot
declare - so the repository ships a second build for it. *Install* from -graph.vsix to enable it.
That build reports itself as `<version>+graph` in the Extensions view (e.g.
`0.4.47+graph`); the distinct version is what makes VS Code offer the
*Restart Extensions* / *Reload Window* prompt after installing it over the
publishable build - accept it, otherwise the previous build keeps running.

## Safety

- Nothing is rewritten without a recovery point, and destructive steps show a
  confirmation with the concrete plan first (`geco.confirmDestructiveOperations`).
- A repository with a half-finished merge/rebase or a stale lock **stops the
  operations before they start**, with the reason and the way out.
- Ref updates are atomic, so a branch someone else moved is never clobbered.
- **Clean History** is the one operation git itself cannot undo: it refuses a dirty
  tree or a linked worktree up front, insists on a `git bundle` of every ref,
  excludes the recovery points from the rewrite, and journals where the bundle is.
  It needs [`git-filter-repo`](https://github.com/newren/git-filter-repo); when it
  is missing the extension offers to install it, and without it nothing is touched.


## Full reference
 commands, menu, setting and limit: [docs/DETAILS.md](docs/DETAILS.md).

## License

MIT - see [LICENSE](LICENSE).
