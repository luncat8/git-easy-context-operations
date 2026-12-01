/**
 * The primitives behind every operation that rewrites history (reword, squash,
 * ...): creating a replacement commit object and replaying descendants.
 *
 * Nothing here touches HEAD, the index or the working tree - that is what makes
 * the operations safe to run with uncommitted changes.
 */
import type { CommitInfo, Git } from './git';

/**
 * Write a copy of `sha` with a different message, keeping its tree, its
 * parents (mapped to their rewritten versions when they were rewritten) and its
 * author/committer identity.
 *
 * `info` may carry the commit's data that a caller already fetched (a replay
 * loop that read every descendant up front, in parallel): without it the
 * commit is read here.
 */
export async function rewriteCommit(
	git: Git,
	sha: string,
	message: string,
	mapped: Map<string, string>,
	preserveCommitterDate: boolean,
	info?: CommitInfo,
): Promise<string> {
	const commit: CommitInfo = info ?? await git.commitInfo(sha);
	const committer = preserveCommitterDate
		? commit.committer
		: { ...commit.committer, date: new Date().toISOString() };
	return git.commitTree({
		tree: commit.tree,
		parents: commit.parents.map((parent) => mapped.get(parent) ?? parent),
		message,
		author: commit.author,
		committer,
	});
}

/** True when the commit carries a signature - which a rewrite cannot keep. */
export async function isSignedCommit(git: Git, sha: string): Promise<boolean> {
	const status = await git.signatureStatus(sha);
	return !!status && status !== 'N';
}

/** Drop a recovery ref again after a failed rewrite (its content is untouched). */
export async function discardRecoveryRef(git: Git, backupRef: string | undefined): Promise<void> {
	if (!backupRef) {
		return;
	}
	await git.run(['update-ref', '-d', backupRef]);
}
