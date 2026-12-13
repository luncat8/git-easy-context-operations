
## Install

The built artifacts are committed to this repository, so a clone is enough:

```bash
# sidebar graph, Timeline, SCM menus, palette
code --install-extension dist/git-easy-context-operations-0.4.42.vsix

# plus the context menus in the built-in Source Control Graph
code --install-extension dist/git-easy-context-operations-0.4.42+graph.vsix
```

(`codium --install-extension ...` works the same way.) The `+graph` build also
declares `0.4.42+graph` as its version - that is what the Extensions view
shows, and the different version string is what makes VS Code offer the
*Restart Extensions* / *Reload Window* prompt after installing it over the
publishable build. Accept that prompt: without it the previously loaded build
keeps running and the graph menus do not appear. (Coming from the 0.4.19 pair,
reload the window once by hand after installing 0.4.20 - the 0.4.19 builds
shared their version string, so VS Code could not know it had to ask.)

For the `+graph` build, allow the proposed API once - inside the editor run **Git Easy Ops: Enable Source
Control Graph Menu...** and pick `product.json` or `argv.json`, or edit the file
yourself and restart:

```jsonc
// ~/.vscode/argv.json (~/.vscode-oss/argv.json for VSCodium)
{ "enable-proposed-api": ["luncat8.git-easy-context-operations"] }
```

**Git Easy Ops: Why Don't I See the Menus?** tells you which half is missing.
Once the graph menus really are visible in the running VS Code session, that
entry leaves both headers by itself (a grant that still needs the restart
keeps it); the Command Palette always keeps the command.



## Build it yourself

One command, on Linux, macOS and Windows - it installs what is missing and
produces both `.vsix` files in `dist/`:

```bash
python3 build.py            # or: python build.py
python3 build.py --install  # ...and install the graph build into VS Code
python3 build.py --help
```

Or with npm directly:

```bash
npm install
npm run package         # publishable build
npm run package:graph   # + the Source Control Graph context menus
```

`npm run package:graph` patches `package.json` temporarily and always restores it -
never publish a manifest that declares `enabledApiProposals`.

## Development

```bash
python3 build.py --tests   # or: npm ci && npm test && npm run package
npm run test:vscode        # integration smoke test inside a real VS Code
```

`src/core/` is the git engine (pure TypeScript, injectable process spawner, UI
interface - that is why it is testable without an editor); `src/vscode/` and
`src/extension.ts` are the thin adapter.

# Git Easy Ops - full reference

The deep detail that used to fill `README.md`: every command, every menu
surface, the settings table, the known limits and the release checklist. Kept
out of the Marketplace listing, which shows the short `README.md` instead.

Repository: https://github.com/luncat8/git-easy-context-operations

## Features

| # | Command (palette: `Git Easy Ops: ...`) | What it does |
|---|----------------------------------------|--------------|
| 1 | **Rename Commit Message...** / **Append to Commit Message...** / **Search and Replace in Commit Message...** | Rewrites the message of *any* commit, not just the last one: `v0.2` → `v0.2 add new button`. Descendant commits are replayed with identical trees, parents and author dates. *Search and Replace in Commit Message...* is hidden by default - tick it back on in **Customize Context Menus...**. |
| 2 | **Fast-Forward Default Branch to Commit...** / **Fast-Forward Branch to Commit...** | Moves `main` (or a branch you pick) onto the selected commit. The old tip is parked on a backup branch named `old` (or whatever you type) *before* anything moves. (keeping the old tip as a backup branch - or removing that backup right away when it is redundant)|
| 3 | **Force Push (with lease)...** / **Force Push (--force)...** | Pushes the rewritten history. `--force-with-lease` refuses to overwrite work a colleague pushed since your last fetch. |
| 4 | **Apply Patch at Proper Base...** / **Find Proper Base for Patch...** / **Apply Patch Automatically** | Finds the commit a patch was made against (exact blob match, clean apply, then 3-way) and applies it there - on a new branch or in a separate worktree, so your checkout is never disturbed. All three are header buttons (view toolbar, and the built-in graph's toolbar in the `+graph` build): a patch comes from a file and lands at the base the search finds, so it belongs to the whole repository, never to the commit that was clicked - they no longer sit on commit rows. **Apply Patch Automatically** asks nothing: it re-applies the patch file last used successfully (remembered across repositories in the editor's workspace state by default, or per repository via `geco.lastPatchFileScope`), with the default destination and a branch name derived from the patch - unless the patch applies cleanly on the latest HEAD itself, in which case it is applied directly on the current branch and no branch or worktree is created at all - and **never commits**: the change (a mailbox patch included - it is applied with `git apply`, not `git am`) lands staged in the working tree, on the new branch / in the worktree or on the current branch, and you commit it yourself with your own message and authorship. Once that commit exists, the next click recognises the patch as already in the graph by its patch-id; clicking again *before* committing applies the file once more (on the dirty tree the new-branch destination falls back to a separate worktree, which the report says). The file dialog only opens when there is no remembered file, or the remembered one is missing/unreadable, is not a patch, is already in the graph (its commit is reachable, or every commit of it has a patch-id twin among the newest 200 commits of `--all`), or does not apply for any other reason; a file picked in that dialog that also fails is reported as an error instead of reopening the dialog. Only a successfully applied file becomes the remembered one. |
| 5 | **Create Backup Branch...**, **Show Backups and Recovery Points**, **Undo Last Operation** | The safety net: hidden recovery refs under `refs/geco/`, backup branches, and a journal of everything the extension did. **Undo Last Operation** is also a header button, opens the same newest-first list as the Command Palette, and can roll back an older entry together with every newer operation. |

| 6 | **Squash Selected Commits...** / **Squash with Previous Commits...** | Turns a run of commits into one: `wip` + `fix tests` + `review feedback` → a single commit that keeps the tree of the newest one (and the message you type, pre-filled with that newest message). If the combined tree matches the base (for example, adding and then removing a file), the selected commits are removed instead of creating an empty commit. In the sidebar **Graph** group Ctrl/Shift-click the rows and pick *Squash Selected Commits*; from the built-in graph's commit context menu, our view's header or the palette, *Squash with Previous Commits* asks how many commits before the one you clicked should be combined. Commits after the run are replayed with new SHAs, a recovery point is created, and one **Undo** restores everything. |

| 6b | **Reorder Commit in List...** | Moves one commit up or down the first-parent line of history - the list is newest-first, so positive numbers move it *up* (toward the newer commits; `99` climbs toward the top) and negative ones *down*. The default `-1` swaps it with the previous commit, and a number past the end of the list stops at the end. The move only happens when no file the commit changed was also changed by a commit it would cross: otherwise you are shown the files that changed in between and the farthest safe shift (e.g. `+1`) as the only action next to *Cancel* - an automatic move across a conflict is never attempted. The crossed commits and the moved one get new SHAs (the content of the branch tip never changes), a recovery point is created, and one **Undo** restores everything; like every rewrite the report offers the force push when the branch has an upstream. |

| 7 | **Create Branch...** / **Rename Branch...** / **Delete Branch...** / **Check Out Branch...** | Branch work from a commit row ("create a branch *here*") or from a branch row. Renaming asks what should happen to the remote branch it tracks (leave it, rename it there too, or just push the new name); deleting refuses the checked-out branch and refuses unmerged commits until you insist. One journal entry per action, so **Undo** restores names, tips, tracking configuration and deleted remote branches in one click. |

| 7b | **Remove Redundant Branches...** | The cleanup for what fast-forwarding leaves behind. A branch is *redundant* when every commit it points at is already reachable from another branch, tag or remote-tracking branch - deleting it changes no file, no diff and no `git log`, only the list of names gets shorter (`old`, merged feature branches, a second name on the same commit). You get a checkbox list of exactly what would go, each with the ref that already holds its commits; the checked-out branch, branches checked out in another worktree and the default branch are never offered, and a branch whose commits only *it* has is kept and reported with the count. Every tip is re-verified right before deletion, so a scan that went stale deletes less, never more. Remote-tracking branches are part of the list too: a branch that was merged on the remote (`origin/fix/x` while `origin/main` holds every commit of it) is offered as *remote branch on origin*, and one question decides whether it is deleted there as well (`git push --delete`) or only its local remote-tracking ref goes - the default keeps the branch on the remote. The remote's default branch and the remote copy of the checked-out branch are never offered, and neither is a remote branch a surviving local branch still tracks. When it runs right after a fast-forward ("Move and clean up redundant branches…"), only branches on the history of the new tip are offered - the line that was just moved; side branches are never listed there. The whole batch is one journal entry - a single **Undo** restores every branch with its tracking configuration and pushes back the remote branches it deleted. It shows up on commit rows as well as branch rows, and on every one of them it is the **last** entry of the branch group, directly behind **Create Branch...**|

| 8 | **Clean History (Remove Dead Paths)...** | The whole-graph operation: scans every branch, tag, remote-tracking branch *and* HEAD for paths that exist only in old commits, shows them with the size they still occupy, writes a `git bundle` backup of every ref, then rewrites the history with `git filter-repo` (recovery points under `refs/geco/` excluded, so **Undo** of earlier operations keeps working). Afterwards it puts the remotes filter-repo removed back, rescans to verify, journals where the bundle is, and offers the force push. Without `git-filter-repo` installed it **offers to install it for you** (pip, Homebrew, or the system package manager when sudo needs no password) and continues the cleanup once the tool is in place - the exact script is the fallback, not the answer. |

| 10 | **Diagnose Push / Sync Trouble...** | Answers "why can I not push or sync?" from the repository itself: an unfinished merge/rebase/cherry-pick (and its conflict markers), a stale `index.lock` left by a killed git process, a branch with no upstream or an upstream that is gone from the server, and - the reported accident - **the same work committed twice**, where a local commit and a commit on the remote carry byte-identical trees under different hashes and `git push` is rejected as non-fast-forward. It says what a push would do, explains why the **Sync** button makes the duplicate case *worse* (its `git pull` half merges the remote copy back in, or stops half-way with a conflict - the "unfinished repository" state), and offers the repairs, one at a time and re-checked after each: abort the unfinished operation, remove the stale lock, rebase onto the remote copy (git drops the already-applied commits itself), point the branch at the remote copy when nothing local is unique (old tip parked on a backup branch first), force push with lease, fetch (with a short timeout, so "the network is down" is an answer instead of a hang), publish. Every repair that touches a ref is journaled - one **Undo** puts it back. See `docs/STUCK-STATES.md` for the reproductions.

| 11 | **Open Current Version for Edit** (editor context menus) | Right-click the tab/title of a read-only `git:` history or revision editor, or right-click inside a diff editor, to open the same file's current working-tree version in a pinned editable tab. It uses the revision URI's recorded path (or the modified side of the diff), preserves Remote-SSH authorities, and warns instead of creating an empty file if the path was deleted or renamed away. This is the stable-API alternative to the graph's inaccessible per-file menu and needs no `+graph` build. |
| 9 | **Customize Context Menus...** / **Restore Menu Item Defaults** | The menu editor: a checkbox tree of every menu Git Easy Ops contributes, grouped by surface (sidebar commit/branch rows, view toolbar, the *Git Easy Ops* submenu, Source Control title/repository, editor tab/text menus, Timeline, the graph build). Unchecking a row hides that command from **every** menu that shows it - immediately, no reload; checking restores it. One row is hidden *by default* (**Search and Replace in Commit Message...**, shown as "hidden by default" in the editor); everything else is on until you switch it off. Saved in `geco.hiddenMenuItems` (an absent value means the built-in defaults, an explicit `[]` means "show everything"), fail-open by design (with the extension disabled nothing is ever hidden), and every context menu keeps a required *Customize Context Menus...* entry as the way back. |

Plus: **Copy Commit SHA** - and the sidebar view now shows the commit **graph**
(lanes, ref badges, relative dates) with the same context menus on commits and
branches, so the operations work the same in VS Code, VSCodium and Remote-SSH
without any proposed API.

## Where the menus are

**Always available, no flags, VS Code and VSCodium:**

- **Source Control sidebar → "Git Easy Ops" view → "Graph"** - the commit graph
  itself: lane art (`●│╮…`), every ref that points at a commit, relative dates and
  a full context menu on each row - no "Git Easy Ops" submenu to look for, the
  items sit in plain groups (message / commit / branch / move / remote).
  Ctrl/Shift-click selects several commit rows, and **Squash Selected Commits...**
  then combines the whole selection into one commit. Expand a commit to get its
  branches as child nodes - right-clicking one of those gives **Create / Rename /
  Check Out / Delete Branch**, fast-forward, backup and force push. This is the
  stand-in for the built-in Source Control Graph, which cannot be extended without
  a proposed API (see below). The view **reloads itself** whenever an operation
  changes the repository - including the *Undo* you pick in the notification
  afterwards - so what you see is never one squash behind. The *built-in*
  Source Control Graph is refreshed too: whenever something can have changed
  the repository (a journaled operation, an undo, a change on disk) the
  extension asks the git extension to re-sync its state (`git.refresh` for the
  open repository, at most one at a time), and a watcher on the repository's
  git directory picks up changes made elsewhere (another window, the terminal, a
  colleague's push - it ignores the index and the message drafts, which a plain
  `git status` writes). Commands that only read (**Copy SHA**, **Copy
  Repository Web Link**, **Show Backups**, the menu editor) do not start that
  re-sync, so they cannot make the Source Control view scan and show its
  progress bar - and neither does noticing that the command ran in another
  repository than the view showed. Every refresh - and why it happened - is
  logged in the *Git Easy Ops* output channel, including how long a re-sync
  took. Nothing a command *reports* is waited for either: a notification in VS
  Code resolves its promise only when it goes away (10 s for an info message,
  and the Source Control Graph draws progress for as long as a command of its
  caption runs), so messages are shown and the command is done - only `ask`
  (the notification with buttons) waits, because its answer is the point.
  Branch badges under an expanded commit are re-queried from git
  when the row is expanded, so a branch created or deleted elsewhere never
  shows up stale.
- **The same view** also lists all branches and the recovery points/journal.
- **Remove Redundant Branches...** sits on every branch row *and* on every commit
  row (in the branch group, last - right after **Create Branch...**) and in the
  view's `···` menu: it sweeps up the names a fast-forward left behind (see
  feature 7b).
- **Two buttons for the whole graph** (they are not about one commit, so they do
  not sit in a commit row): the *trash* icon in the view toolbar after the
  patch/history actions, and the inline *trash* icon on the **Graph** group row
  itself - both run **Clean History (Remove Dead Paths)...**. The same command
  is the **last** item of a commit row's context menu and of the *Git Easy Ops*
  submenu, for the case where the right-click happens first.
- **One more repository-wide button**, in the view toolbar after the other
  maintenance actions (and in the built-in graph's toolbar in the `+graph`
  build): **Diagnose Push / Sync Trouble...** - it is about the repository, not
  about a commit, so it never sits in a row.
- **The header actions have one deliberate order** - the same on this view's
  header and (with four skips, below) on the built-in graph's header in the
  `+graph` build. After the header's original buttons, ours run: **Apply Patch
  Automatically** (⚡), **Apply Patch at Proper Base...**, **Find Proper Base
  for Patch...**, **Fast-Forward Default Branch to Commit...**, **Squash with
  Previous Commits...**, **Rename Commit Message...**, **Rename Branch...**,
  **Remove Redundant Branches...**, **Clean History (Remove Dead Paths)...**,
  **Undo Last Operation**, **Diagnose Push / Sync Trouble...** and **Copy
  Repository Web Link** (then the **Customize Context Menus...** gear on this
  view). On this stable header the row-targeted four (fast-forward, Squash,
  rename commit, rename branch) open their normal pickers when the header has
  no row selection - without the proposed API there is no built-in graph
  context menu to call them from, so the header is their picker-based entry
  point. The `+graph` header **skips exactly those four**: there they are in
  the context menu of the very commit (fast-forward, Squash, rename commit) or
  branch badge (rename branch) they operate on, and a header copy could only
  guess its target through a picker. *Undo* opens the same newest-first
  journal list as the Command Palette's **Git Easy Ops: Undo Last Operation**
  command.
- **The patch buttons live in the same headers** for the same reason:
  a patch is read from a file and applied at the base the search finds - the
  clicked commit was never its target - so they no longer appear on commit rows
  or in the commit submenu. The interactive two still ask where the patch comes
  from and where it should go; the automatic one asks nothing (see feature 4).
- **Editor tab / title and editor text context menus** - right-click a read-only
  `git:` history or revision tab (where *Reopen Editor With...* appears), or
  right-click inside a diff editor, for **Open Current Version for Edit**. It
  needs no proposed API, so it is available in both builds. The current
  working-tree file opens as a separate pinned editable tab; deleted files are
  reported instead of opened as empty documents.
- **Timeline view** - right-click a commit row of the selected file
  (`timelineItem == git:file:commit`).
- **Source Control title / repository menu** (`···`) → *Git Easy Ops*.
- **Command Palette** → `Git Easy Ops: ...` (asks for the commit when nothing is selected).
- **The gear icon** in the view toolbar - and **Customize Context Menus...** as the last
  entry of every context menu the extension contributes - opens the menu editor below.

### The built-in **Source Control Graph** (commit and branch rows)

Adding entries to that graph needs a **proposed** VS Code API
(`contribSourceControlHistoryItemMenu` - still proposed as of VS Code 1.142,
re-checked on 2026-10-16 against `microsoft/vscode` `main`; the tracking issues
[microsoft/vscode#201997](https://github.com/microsoft/vscode/issues/201997) and
[microsoft/vscode#226144](https://github.com/microsoft/vscode/issues/226144) are open). A
Marketplace-published extension cannot declare it, so the repo ships a second
build, and VS Code additionally requires the proposal to be **allowed** for the
extension id. Both halves are needed:

1. install the graph build (`dist/git-easy-context-operations-0.4.42+graph.vsix`), and
2. allow the proposal - easiest via `product.json` (no command line at all):

```jsonc
// <install>/resources/app/product.json
"extensionEnabledApiProposals": {
  "luncat8.git-easy-context-operations": [
    "contribSourceControlHistoryItemMenu",
    "contribSourceControlHistoryTitleMenu"
  ]
}
```

   ...or per user in `~/.vscode/argv.json` (`~/.vscode-oss/argv.json` for
   VSCodium), or per launch with `code --enable-proposed-api <id>`.

   Inside the editor, **Git Easy Ops: Enable Source Control Graph Menu...** offers
   both files, writes the entry (with a backup) and reports what is still missing.
3. restart VS Code or ctrl-shift-p Developer: Reload Window

To edit a changed file from a commit, right-click the commit and choose
**Open Changed Files for Edit...**. Select one or more current working-tree
files in the picker; missing files are omitted. For a rename, the path at that
commit is used; later renames are not followed. This is on the commit row
because VS Code does not expose the graph's individual file-row menu to
extensions, even through the current proposed menu API. Once one of those
read-only file versions is open, the editor tab / text **Open Current Version
for Edit** action above reaches the same current file in one click, with no
commit picker.

In the graph, the items are **flattened into the groups the built-in entries
already use** instead of hiding in a "Git Easy Ops" submenu:

| Group (next to the built-in items) | What this build adds |
|------------------------------------|----------------------|
| *Cherry Pick* (`4_modify`) | **Squash with Previous Commits...**, **Reorder Commit in List...**, **Rename Commit Message...**, **Append to...**, **Search and Replace in...** |
| *Create Branch...* (`2_branch`) | **Remove Redundant Branches...** - last in that group, directly behind the built-in *Create Branch...* (`2_branch@2`). Deliberately **not** on the branch badges - see below. |
| new section (`7_move`) | **Fast-Forward Default Branch to Commit...**, **Fast-Forward Branch to Commit...**, **Create Backup Branch...** |
| new section (`8_remote`) | **Force Push (with lease)...**, **Force Push (--force)...** |
| graph *toolbar* (`scm/history/title`, `navigation`) | After **all** the original buttons - the workbench's reference pickers (`navigation` orders 0-2), git's Fetch / Pull / Push / Publish (`navigation@900`-`903`) and the graph Refresh (order 1000) - at `navigation@1010` and behind: **Apply Patch Automatically**, **Apply Patch at Proper Base...**, **Find Proper Base for Patch...**, **Remove Redundant Branches...**, **Clean History (Remove Dead Paths)...**, **Undo Last Operation**, **Diagnose Push / Sync Trouble...**, **Copy Repository Web Link**. No `\|` separator can be contributed between the originals and ours: only the one `navigation` group renders as buttons in a view caption, so there is no group boundary to hang a separator on (a second group would land in the caption's `…` overflow instead). Fast-forward, Squash, rename commit and rename branch have **no** buttons here - in this build they are context-menu items of the very commit row / branch badge they operate on (above); the stable view header keeps them as picker-based buttons. Undo opens the same newest-first list as the Command Palette. The web link is built from `origin` (or the first remote with a web address), e.g. `git@github.com:acme/app.git` -> `https://github.com/acme/app`, and never contains credentials |

Nothing is duplicated: the built-in graph already offers checkout, create branch,
create tag, cherry pick, copy commit id and - on a branch badge - delete branch,
so this build does not repeat them. The one thing git has no counterpart for is
renaming a branch, which is why **Rename Branch... › main** appears on the ref
badge itself (`scm/historyItemRef/context`: VS Code only accepts plain commands
there and builds the per-ref entry itself, exactly like *Checkout › main* and
*Delete Branch › main*).

**Remove Redundant Branches...** is deliberately *not* on those badges: VS Code
would expand the entry per ref into sub-items like *Remove Redundant Branches... ›
main*, and a sub-item carrying the selected branch name reads as "this branch
gets deleted" - the opposite of a whole-graph cleanup whose list of victims only
exists after the scan. It sits flat on the commit row and on the graph toolbar
instead; clicking it shows the redundant branches as a checkbox list, all
pre-ticked, and OK removes exactly the ticked ones.

The built-in graph cannot select several rows, so use **Squash with Previous
Commits...** there - it asks for the number of commits before the one you clicked.
Our own **Graph** group above is multi-select, so *Squash Selected Commits...*
works on any contiguous run you select (a gap or a selection spanning two branches
is refused with an explanation instead of guessing).

Running from source (`F5`) needs no flag at all: an Extension Development Host
grants the proposals listed in `enabledApiProposals`.

### Customize Context Menus...

`Git Easy Ops: Customize Context Menus...` reveals the hidden **"Git Easy Ops Menu Editor"**
view in the Source Control sidebar: one collapsible surface per real menu, one
checkbox per command. It is a plain native tree - no webview, nothing loaded
until you open it.

- One switch hides the command **everywhere** (sidebar commit menu, branch menu,
  submenu, Timeline, graph build) - that is what "I don't want this item" means.
  The Command Palette, keybindings and other extensions keep working regardless.
- **Search and Replace in Commit Message...** is hidden **by default** (its box
  starts unchecked, with a "hidden by default" note); every other item starts
  visible. Tick it to keep it - an explicit choice always wins over the default.
- **Why Don't I See the Menus?** has one extra condition beyond its switch: it
  hides itself while the proposed graph menus are actually visible in the
  running session (even with its box ticked), and comes back whenever they are
  not - the proposed-API question answers itself once the menus are on screen.
  Its palette command is always available.
- The *Customize Context Menus...* entry itself is locked (the way back), and the
  palette command **Restore Default Menu Items** puts the list back to the
  built-in defaults (showing everything except the default-hidden rows).
- Hidden state lives in `geco.hiddenMenuItems` (user scope by default; a
  workspace value keeps this workspace different). An **absent** value means
  "the built-in defaults apply"; an explicit `[]` means "show everything".
  Unknown ids are kept, so a downgrade never loses customizations.
- **Known limits** (VS Code has no API for more): built-in git items (*Cherry
  Pick*, *Compare*, ...) cannot be hidden - microsoft/vscode#9285 is open since
  2016. Items cannot be reordered or moved between sections. Immediately after
  startup (or with the extension disabled) everything is visible until the state
  is applied - fail-open by design.

### Manage Dialog Decisions...

Saved dialog decisions are **off by default** (`geco.rememberDialogDecisions`).
Turned on, an eligible confirmation gains a second button -
**Force Push | Force Push (always) | Cancel** - and picking "(always)" saves
that one affirmative answer for the configured scope, so the same question is
skipped next time. By default the scope is all repositories in this workspace;
`geco.dialogDecisionScope` can instead select `global` (all workspaces in this profile) or `perRepository` (within this workspace). `geco.rememberForceDialogDecisions`
controls the force-related questions and requires the master switch. The ordinary button stays first (Enter never enrols), and
a one-time answer, Cancel or dismissal never saves anything.

`Git Easy Ops: Manage Dialog Decisions...` reveals the hidden **"Git Easy Ops
Dialog Decisions"** view: one native-tree row per question the extension can
ask, showing **Default (not enabled)**, **Enabled — always "<label>"**, or
**Saved — inactive: mode disabled** while the master switch is off. Tick a
row to enable it (destructive answers ask once more, in a modal that is
itself never rememberable), untick it - or use **Reset Saved Decision to
Default** - to ask again. Ineligible rows (Undo, removing a lock file,
rewriting without a backup bundle, installing git-filter-repo, writing the
editor's config files, the fast-forward cleanup *choice*) carry no checkbox
and say why they always ask; inputs, pickers and result-report buttons are
listed as not applicable. **Clear All Saved Decisions...** wipes every
bucket in the active storage after a fresh confirmation naming that scope: all workspace buckets for workspace/perRepository, or the global bucket for global. It does not change the master switch.

**Git Easy Ops: Debug Saved Dialog Decisions** answers "what is actually
saved?" without opening the view: it prints - to the Output channel and to
the clipboard, ready to paste into a chat - where this window's decisions
live (workspace or profile-global state), the workspace storage folder,
window concurrency limitations, every decision setting and where its
effective value comes from (user / workspace / default), the bucket key
dialogs read right now, the raw `geco.dialogDecisions.v1` JSON verbatim, a
keep/ignore verdict for every stored entry (stale `policyVersion`s, unknown
ids and junk shapes are named instead of silently reading as unset), and
the rows the management view shows for that bucket.

The dialog-decisions view is contributed by `package.json`, and VS Code only
knows the views of the manifest the window loaded. A window that is still
running the previous build - an extension updated in place, *Restart
Extensions*, a development host left open - answers the view creation with
`No view is registered with id: geco.dialogDecisions`. **That is expected after
an update, not a failure:** the extension logs it, reports it once with a
**Reload Window** button, and starts everything else normally (no reload
required for the commands themselves, only for the view). See
`src/core/viewAvailability.ts`.

Boundaries, all pinned by tests: force push with lease and hard `--force`
are separate decisions; deleting locally never approves deleting on the
remote; a saved answer is about the *question*, so the branch/commit/remote
still come from each run, and repository checks, lease checks, recovery
points and journaling all still run. Decisions live in extension workspace
state (`geco.dialogDecisions.v1` - per-repository or workspace bucket in
workspaceState, separate global bucket in profile-global state). The old
workspace-only `global` scope is now `workspace` and remains the default.
Explicit `global` settings now select the new scope; change them to `workspace`
for the old behavior. Existing approvals are not promoted automatically; enable
new global approvals deliberately. State is not Settings Synced; profiles and
remote extension hosts may be separate. Concurrent windows can have stale state
or overwrite changes. No SHAs, texts or credentials are stored.
unknown or outdated entries read as unset,
and a store that fails to read or write falls back to asking / to the
one-time answer. The full specification and inventory is
[next-actions-and-saved-decisions.md](next-actions-and-saved-decisions.md).

## Install

The built artifacts are **committed to this repository**, so a clone is enough -
no toolchain needed:

```bash
# sidebar graph, Timeline, SCM menus, palette
code   --install-extension dist/git-easy-context-operations-0.4.42.vsix
codium --install-extension dist/git-easy-context-operations-0.4.42.vsix

# recommended graph: the same plus context menus in the built-in Source Control Graph
code   --install-extension dist/git-easy-context-operations-0.4.42+graph.vsix
codium --install-extension dist/git-easy-context-operations-0.4.42+graph.vsix
```

For the recommended graph, allow the proposed API once - inside the editor run **Git
Easy Ops: Enable Source Control Graph Menu...** and pick `product.json` (no
command line) or `argv.json`, or edit the file yourself:

```jsonc
// ~/.vscode/argv.json (~/.vscode-oss/argv.json for VSCodium), then restart
{ "enable-proposed-api": ["luncat8.git-easy-context-operations"] }
```

`dist/git-easy-context-operations-0.4.42.vsix` (no `+graph`) is the Marketplace-safe
build: same commands, but they appear in the sidebar graph, Timeline, the Source
Control title/repository menus and the palette instead of the graph rows.
**Git Easy Ops: Why Don't I See the Menus?** tells you which half is missing (and
disappears from both headers once the graph menus are visible in the running
session; the palette keeps it).

Building them yourself:

```bash
npm install
npm run package         # publishable build: sidebar graph, Timeline, SCM menus, palette
npm run package:graph   # + the Source Control Graph commit/branch context menus
```

`dist/extension.js` (the bundle both `.vsix` files carry) is tracked as well, so
you can also drop the repository folder straight into your extensions directory.
For the graph menus to render in that case, flip the manifest first:
`npm run graph-menu:on && npm run compile` (`npm run graph-menu:off` reverts it -
do that before publishing).

## Safety

- Nothing is rewritten without a **recovery point**: `refs/geco/...` refs, backup
  branches, and a journal in `.git/geco/journal.json`.
- Destructive steps show a **confirmation with the concrete plan** (which commits
  change, which branch moves, what the remote will lose). Turn it off with
  `geco.confirmDestructiveOperations`, or save individual answers per
  repository with `geco.rememberDialogDecisions` (off by default; Undo, lock
  removal and rewriting without a backup bundle can never be saved).
- Ref updates are **atomic** (`update-ref <ref> <new> <expected>`): if something
  else moved the branch in the meantime, the operation fails instead of clobbering.
- **Deleting a branch** refuses the one you have checked out, and refuses a branch
  with commits that exist nowhere else until you explicitly say "Delete anyway" -
  the confirmation lists those commits.
- **Undo of a remote change** never clobbers a colleague: a remote branch we pushed
  is only deleted again while it still points at the sha we left behind
  (`--force-with-lease`).
- **Clean History** is the one operation git itself cannot undo (every commit gets
  a new SHA), so it refuses a dirty working tree or a linked worktree *before*
  anything is written, insists on a `git bundle` backup of *every* ref (full ref
  names, recovery points included) next to the repository, excludes the recovery
  points from the rewrite, verifies with a rescan, and journals the bundle path -
  that journal entry is the map back. If the bundle cannot be written it stops
  and asks; without `git-filter-repo` on `PATH` it touches nothing at all.
- Patch probing never touches your index or working tree; a failed apply removes
  the worktree and branch it created.
- Every operation that rewrites or moves refs **refuses to start on top of a
  half-finished repository**: a merge, rebase, cherry-pick or revert still in
  progress (and its conflict markers), or an `index.lock` left behind by a
  killed git process, stops the command with a message that names the state and
  the way out - *Diagnose Push / Sync Trouble...* can clean it up. The patch
  flow is exempt from the `git am` (and the `--3way` conflicts) it produces
  itself, because continuing or aborting them is part of that flow.
- After a reword, a squash or a forced move that needs a force push, the report
  says explicitly **not to use VS Code's Sync button** for it: Sync pulls
  (merges) first and folds the old remote history - including the commits the
  operation replaced - back into the branch.
- git runs with `GIT_TERMINAL_PROMPT=0`, `GIT_OPTIONAL_LOCKS=0`, `LC_ALL=C`, no
  shell involved, and a 5-minute timeout (a fetch in the diagnosis uses a short
  60-second one, so an unreachable remote is reported instead of hanging).

## Settings

| Setting | Default | Meaning |
|---------|---------|---------|
| `geco.gitPath` | `""` | git executable (falls back to `git.path`, then `PATH`). |
| `geco.defaultBackupBranchName` | `old` | Where the old branch tip is parked (`old-2`, `old-3`, ... if taken). |
| `geco.backupRefPrefix` | `refs/geco/` | Prefix for hidden recovery refs. |
| `geco.forcePushMode` | `lease` | Default for **Force Push**: `lease` or `force`. |
| `geco.autoForcePushWithLease` | `false` | After rename, squash or branch move, automatically push the rewritten branch to its upstream when needed, using a pinned lease. Never falls back to hard force; failures are reported and the manual action remains. Clean History, other branches and tags are not pushed automatically. |
| `geco.confirmDestructiveOperations` | `true` | Ask before rewriting/moving/pushing. Saved decisions (below) are only consulted where this switch would otherwise show its question. |
| `geco.rememberDialogDecisions` | `false` | Allow "(always)" answers to eligible confirmations, managed by **Manage Dialog Decisions...**. Off: nothing is saved or skipped. |
| `geco.rememberForceDialogDecisions` | `true` | Also allow saved force push, diverged-move and unmerged-delete answers while the master is on. Off keeps saved answers inactive. |
| `geco.dialogDecisionScope` | `workspace` | Share in this workspace, across workspaces with `global`, or per repository within this workspace with `perRepository`. |
| `geco.lastPatchFileScope` | `global` | Share the remembered patch file across repositories in this workspace, or use `perRepository`. |
| `geco.preserveCommitterDateOnReword` | `true` | Keep committer dates when rewording. |
| `geco.commitPickerLimit` | `50` | Commits listed in the picker. |
| `geco.patchBaseCandidateLimit` | `40` | Candidate bases probed for a patch. |
| `geco.applyPatchDestination` | `newBranch` | `current`, `newBranch` or `worktree`. |
| `geco.worktreeFolder` | `.geco-worktrees` | Where patch worktrees are created. |
| `geco.threeWayApply` | `true` | Fall back to `git apply --3way` / `git am -3`. |
| `geco.journalMaxEntries` | `100` | How many operations Undo remembers. |
| `geco.showGraphMenuHint` | `true` | One-time hint about the entry points. |
| `geco.graphCommitLimit` | `200` | Commits listed in the **Graph** group of the sidebar view. |
| `geco.showGraphLanes` | `true` | Draw the `●│╮…` lane art in the Graph group (`false` = plain list). |
| `geco.hiddenMenuItems` | *(no default)* | Row ids hidden from the context menus. No value = the built-in defaults (Search and Replace in Commit Message... hidden); `[]` = show everything. Maintained by **Customize Context Menus...** - edit by hand at your own risk. |

## Development

```bash
npm install
npm run compile        # type-check + bundle to dist/extension.js
npm test               # 500+ headless tests (real git repositories, no editor)
npm run test:vscode    # integration smoke test inside a real VS Code
npm run package        # build the .vsix
```

Press `F5` to run the extension in a development host.

**Layout** - `src/core/` is the git engine: pure TypeScript, an injectable process
spawner and a UI interface, which is why the whole thing is testable without an
editor. `src/vscode/` and `src/extension.ts` are the thin adapter: settings,
output channel, tree view, commands. `src/test/core/` contains the engine tests
(each one builds throw-away repositories), `src/test/vscode/` the smoke test.

## Known limits

- A signed commit loses its signature when it is rewritten (git cannot re-sign
  without your key); you are told when that happens.
- Rewording and squashing need the commit to be reachable from a local branch.
- A squash covers an **unbroken run** of commits (no gaps, no selection across two
  branches); merge commits inside the run are flattened to their first parent.
- **Fast-Forward** moves a branch, it does not rebase: if the branch has commits
  the target does not, you are shown them and asked before anything is forced.
- Undo restores refs, branches, worktrees and (for pushes) the remote branch. It
  cannot un-send an e-mail or undo what a colleague already fetched.
- A remote refuses to delete the branch its `HEAD` points at (usually the default
  branch). Renaming such a branch *on the remote* therefore pushes the new name and
  reports that the old one stayed - change the default branch on the host first.
- Renaming a branch does not rewrite anything: the commits keep their shas, so no
  force-push is needed for the local rename itself.
- A view added by an update only appears after the window is reloaded: a window
  that was already open keeps the view list it loaded, so the extension reports
  the missing view once ("Reload Window") instead of failing to activate.
- **Clean History (Remove Dead Paths)...** needs
  [`git-filter-repo`](https://github.com/newren/git-filter-repo) - without it the extension offers to
  install it (pip / Homebrew / `apt`/`dnf`/`pacman` when sudo works without a password; PEP 668
  "externally managed" Pythons are explained and skipped). If nothing can be installed
  automatically you get the full script to run by hand instead. It rewrites *everything*: every SHA
  changes, every collaborator has to re-clone, and the only way back is the
  backup bundle. Paths with a literal newline in their name are reported but not
  compared (git's line-based output cannot carry them).

## License

MIT - see [LICENSE](LICENSE).

### Blank temporary commit messages

**Rename Commit Message...** accepts empty or whitespace-only input and stores
one space. Escape still cancels. As with any rename, affected commit SHAs change;
recovery points and Undo Last Operation remain available.

In **Git Easy Ops Menu Editor**, right-click an action and choose **Copy item
name** to copy its displayed title for a chat or bug report.

### Release channels

Keep the default manifest free of proposed APIs for Marketplace publication.
The `+graph` VSIX is an experimental, manually installed alternative for users
who want the built-in Source Control Graph menus. Proposed APIs may change;
do not publish that flavor to the Marketplace (including as a pre-release).
See [VS Code's proposed API policy](https://code.visualstudio.com/api/advanced-topics/using-proposed-api).

Before the first Marketplace release:

1. Run `npm ci`, `npm test`, and the VS Code smoke test
   (`xvfb-run -a npm run test:vscode` on Linux with Xvfb installed).
2. Manually check the Menu Editor, clipboard action, blank commit rename and
   undo, in both flavors. Test the declared minimum VS Code version as well.
3. Bump the version before a new build, then package the stable flavor with
   `npm run package`. Check its VSIX contents and Marketplace listing text.
4. Sign in to the Marketplace publisher management page, create/verify the
   `luncat8` publisher, and upload the stable VSIX. Keep credentials out of Git.
5. Distribute the separately built `npm run package:graph` VSIX through a
   GitHub release, with the proposed-API opt-in instructions above.
