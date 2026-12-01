### How undo works

The extension stores its journal in the repository’s **common Git directory**, at `geco/journal.json`—normally `.git/geco/journal.json`. It records up to 100 entries by default. History rewrites also create recovery refs under `refs/geco/`.

Undo normally runs **newest first**. For guarded ref changes, it restores the old value only if the ref still has the value the extension recorded after the operation. That guard is intentional: otherwise an external commit or ref change could be overwritten.

Not every external operation invalidates undo. For example, an unrelated branch change need not block it. But a new commit on the same branch changes its tip, so the guarded undo is blocked; the newest-first policy can then block older entries too.

**Showing those blocked entries as if they were usable was a UI problem.** The update marks them unavailable and excludes them from the undo picker while retaining the journal and recovery points. It also labels manual-only recovery entries. The preflight checks local refs, not everything: remote and worktree steps can still fail, and some undo operations can perform hard resets or force pushes.



| Question | Answer |
|---|---|
| Undo any change inside the system? | Yes — every ref-changing operation is journaled with a recovery point. |
| Undo any change outside the system? | Only detection/blocking via the `expected` guard; true arbitrary undo would require a snapshot system (i.e., reimplementing a VCS). No redo exists today. |
| Big data? | No — reference-only JSON, ~KB for 100 entries. Large only if you add content snapshots for external/uncommitted changes. |
| Local or GitHub? | Local, in `.git/geco/journal.json` (common git dir). Never uploaded. |

If you want, I can sketch what a "redo" stack or an "external-change snapshot" layer would concretely require in this codebase — but note that would be an implementation task, which needs a write-capable agent rather than this read-only session.
