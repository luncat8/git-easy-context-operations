# Bug and performance review — 0.4.42

A read-through of the whole extension (every file under `src/core`, `src/vscode`,
activation in `src/extension.ts`), with the suspicious spots verified against a
real git (2.39.5) in scratch repositories and the two real bugs fixed. Full
suite green afterwards: 851 pass / 0 fail / 1 skipped.

Everything in **Fixed in this release** is in 0.4.43; everything in
**Confirmed OK / not a bug** and **Open findings** is report-only.

---

## Fixed in this release (0.4.43)

### 1. `applyPatch` dropped the caller's explicitly requested base (bug)

`collectCandidates` appended the caller's `extraCandidates` **last**, after the
ranked heuristic candidates, and then cut the list to `maxCandidates` — so
`applyPatch`, which passes `maxCandidates: 1` when a base was requested, kept
the *first heuristic guess* (the merge base of source and target) and silently
discarded the base the caller asked for. The patch was then applied to — and
its "wrong base" error blamed — a commit nobody named, while the requested
base was never probed at all.

Concretely: the interactive flow (`applyPatchAtProperBase`) first searches the
proper base, then calls `applyPatch` again with that base pinned. The pin was
fictitious: whenever the merge-base guess differed from the found base, the
apply ran against the guess. A range patch whose pre-image is an *older*
ancestor reliably hit this: the flow chose the right base, the apply used the
source commit's parent instead, and the user got
`The proper base for this patch is <parent>, not HEAD` — an error about a
commit nobody requested, for an apply that should have succeeded.

**Fix** (`src/core/patch.ts`): the requested base is collected **first**,
marked as seen so no heuristic ranks the same commit under a discovered label,
and exempted from the candidate limit. It is now always `evaluated[0]`, which
is what `applyPatch` already assumed. The refusal when the requested base is
not HEAD (destination `current`) now says "the requested base … is not HEAD"
instead of inventing a proper base. Regression tests: the candidate unit
(`maxCandidates: 1` keeps the requested base), the apply-level test with a
range patch (`base` ≠ the source commit's parent), and the refusal wording.

Note: one controller test codified the *buggy* outcome ("patch does not fit"
conflicted because the wrong base was used); it now builds a patch whose index
line references real blobs so the 3-way merge genuinely starts everywhere and
finishes nowhere — the conflict and rollback assertions are unchanged.

### 2. Squash ordering was quadratic in git processes (performance)

`orderSquashSelection` asked `git merge-base --is-ancestor` once per **pair**
to build an ancestor-depth table, then verified the chain pairwise again: a
50-commit selection spawned **2 549** git processes (~6.3 s wall clock on this
machine, and on Windows each spawn costs far more).

**Fix** (`src/core/squash.ts`): the order is peeled from the top with
`git merge-base --independent` — the one commit no other selected commit can
reach is the newest; removing it and repeating yields the chain, one process
per commit. The selected refs resolve in parallel, and the chain is still
verified pairwise (cheap: adjacent pairs only). Diverged selections are
refused exactly as before (`not-a-chain`). Measured: **149 spawns / ~0.4 s**
for the same 50 commits (17× fewer processes, 16× faster).

The descendants replayed after the combined commit are now read in **one
parallel sweep** (commit info + raw message per commit) before the rebuild
loop, which must stay sequential (each rebuild needs its parent's new sha).
`rewriteCommit` (`src/core/rewrite.ts`) accepts a pre-read `CommitInfo` so the
loop does not re-fetch what it already has. Behaviour is unchanged — the
messages still come from `cat-file commit` for byte-for-byte fidelity.

### 3. Redundant-branch scan spawned a history walk per candidate (performance)

`findRedundantBranches` ran one `for-each-ref --contains <sha>` per candidate
branch, plus one `merge-base --is-ancestor` per candidate for the
fast-forward-flow filter, and the remote-branch scan repeated the
`--contains` calls — a process per branch, each re-walking the history.

**Fix** (`src/core/redundantBranches.ts`): one shared reachability pass —
ref tips once (`for-each-ref` with peeled tag objects), the `--parents` graph
once (`rev-list` over the same three ref groups the old answer used) — and a
per-target walk over the children edges answers exactly what `--contains`
answered, in ref-listing order. The "on the line of history" filter is one
`rev-list <commit>` pass. Scan results are unchanged (22 tests, plus a new
`ancestorOf` test that had no coverage before).

### 4. Force-push failure misclassification (bug, narrow)

`leaseRefused` treated any failing push whose output *mentions*
`--force-with-lease` as a lease refusal ("the remote branch changed since
your last fetch"). Real git (2.39.5, tested) never mentions the flag on a
plain non-fast-forward rejection — but a server-side hook that echoes advice
does, and then the error lied about the cause. Only git's actual lease
refusal ("stale info") and the `denied (non-fast-forward)` wording are treated
as a refusal now. A new test installs a `pre-receive` hook whose advice
mentions the flag and asserts the `git-failed` classification.

### 5. Small ones

- `dedupeSorted` (`src/core/cleanHistory.ts`) did not sort; it does now, so
  the plan, the report and the manual rescan script list paths in one stable
  order.

---

## Confirmed OK / not a bug (checked, no change needed)

- **`commands.after` never runs `sh -c`** — suspicion from the read: the
  rescan script in the clean-history plan is stored as `['sh', '-c', script]`,
  which would fail on native Windows. False alarm: nothing executes
  `commands.after`; `runHistoryClean` re-implements every step natively
  (remotes, verification, recovery refs, gc). The `sh -c` entry (and the whole
  `after` array) is dead data — only `commands.script` (the *manual* script a
  user runs in their own POSIX shell when filter-repo is missing) reaches the
  user, as text.
- **Remote branch deletion with a pinned lease** — verified against a real
  remote: deletes with the current sha, refused with "stale info" when stale.
- **historicalPaths → filter-repo path coverage** — a suspicion that paths
  were lost between the scan and the rewrite did not hold up: the dead set is
  exactly `historical − alive` over the same ref groups the rewrite targets,
  quoting is undone (`core.quotePath=false` + C-quoted fallback), and paths
  still held only by recovery refs are handled by the explicit
  keep-refs/rewrite-refs decision the confirmation explains.
- **`rewordCommit` reads `commitInfo` + `rawMessage`** — two reads of the same
  commit. Deliberate: `%B` and `cat-file commit` can differ under
  `refs/replace`, and the flow promises byte-for-byte fidelity. One interactive
  flow, two extra processes — not worth weakening the guarantee.
- **The apply-probe never touches the user's index or worktree** (throw-away
  index; verified by an existing test).
- VS Code layer spot-checks: repository/settings resolution, menu context
  state machine, tree refresh coalescing, `uiAdapter` report paths, argv.json
  patching, HTML/Live-Server file detection, web links — all clean.
- Controller conventions match AGENTS.md: endless-progress fix
  (`reportResult`/`settled`), one-decision-one-confirmation via
  `{ confirmed: true }`, capped repairs, registry-ineligible questions stay
  interactive.

---

## Open findings (report-only, not changed)

### Performance candidates

1. **`git.ts changedFiles`** spawns twice (name-status, then a second call for
   renames) where one `diff-tree --no-commit-id -r -z -M --root <sha>` would
   do. Caveat: `--root` changes the empty-tree diff for root commits — decide
   the wanted root-commit semantics first.
2. **N+1 sequential reads in replay loops** — the squash replay was fixed;
   the same shape remains in `reorder` (`findCrossedBlocker` runs
   `changedPaths` per crossed commit; the rebuild loop reads
   `commitInfo`+`rawMessage` per commit) and in the reword descendant replay.
   All are batchable the same way (parallel prefetch before the sequential
   rebuild). Smaller selections, so lower priority than the squash fix.
3. **`fastForward.listDiscarded`** reads one `commitInfo` per discarded sha
   and one `revList` even for a pure fast-forward (where nothing is
   discarded). Early-exit on the pure-ff case is trivial.
4. **`pushSync.analyzeSync`** reads `commitInfo` per local-only commit and two
   `treeOf` per duplicate pair — batchable with `cat-file --batch-check` or a
   parallel sweep.
5. **`patch.ts` re-parses the raw patch ~3–5×** per apply (`parsePatch` on the
   same text in `findProperBase`, binary recovery, and the apply step). Each
   parse is cheap CPU-wise; only worth it if profiles ever show it.
6. **`recoverableBinaryFiles`** runs one `hash-object` per (binary file ×
   directory candidate) — fine for the usual one-file patch, quadratically
   noisy for pathological inputs.
7. **`squashCommits` double fetch** — the caller (`runSquash` flow in the
   controller) fetches commit infos for the preview, then `squashCommits`
   re-resolves the same commits. One shared read would shave a handful of
   processes off every squash.
8. **Squash ordering still spawns per commit** (149 for 50). A single
   `rev-list` + in-memory topo order would be O(1) processes, but the current
   shape keeps the refusal semantics trivially correct — only revisit if
   100-commit squashes become a thing.

### Minor behavioural notes (harmless today, worth knowing)

1. **`branch.ts createBranch` undo loses detached-HEAD state** — the journal
   entry stores `checkoutRef: undefined` for a branch created from a detached
   HEAD, so Undo restores the commits' branch but not the detached checkout.
2. **`safety.ts undo()` rewrites the journal with a plain `fsp.writeFile`**
   while `record` uses tmp+rename, and the read-modify-write is not
   single-flighted — two windows undoing at once can lose an entry. Same
   window-risk class the saved-decisions docs already acknowledge.
3. **`reportFastForward` omits the hard force-push button** unless
   `forcePushMode === 'force'`, while the reword/squash/reorder reports offer
   both lease and hard follow-ups — an inconsistency in the follow-up buttons,
   not in behaviour.
4. **Clean-history verification wording** — after a rewrite that kept recovery
   refs, any *remaining* dead path is attributed to "still held by the
   recovery points" without checking (it can also mean a path filter-repo
   refused to touch, e.g. quoting mismatches). Cosmetic: the count is right,
   the attribution is a guess.
5. **`cleanHistory.ts deadPathsFileFor`** writes the paths file into the
   repository's git dir (per repo) — fine, but it is never cleaned up if the
   flow is cancelled before the rewrite; a stale file only costs bytes.

### Test-coverage gaps worth closing eventually

- `ancestorOf` in the redundant-branch scan had **no** direct test until this
  release (added).
- The requested-patch-base behaviour had no test with `base` ≠ the source
  commit's parent — exactly why the bug survived (added).
- `commands.after` is dead data; if it ever gains a runner, the `sh -c`
  Windows gap becomes real. Either delete the field or write the runner with
  argv-array steps only.
