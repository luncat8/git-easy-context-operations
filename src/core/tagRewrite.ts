/** Keep local tag names attached to the commits a rewrite replaces. */
import { GecoError } from './errors';
import type { Git } from './git';

/** Recreate annotated tag objects without changing their tagger, message, or nesting. */
export async function movedTags(git: Git, commits: ReadonlyMap<string, string>): Promise<{ ref: string; oldValue: string; value: string }[]> {
	const listed = await git.run(['for-each-ref', '--format=%(refname)%00%(objectname)', 'refs/tags/']);
	if (listed.exitCode !== 0 || listed.timedOut || listed.truncated || listed.stdout.includes('\ufffd')) {
		throw new GecoError('rejected', 'Could not safely list local tags; nothing was rewritten.');
	}
	const cache = new Map<string, string>();
	const remap = async (sha: string): Promise<string> => {
		const commit = commits.get(sha);
		if (commit) { return commit; }
		const cached = cache.get(sha);
		if (cached) { return cached; }
		if (await git.ok(['cat-file', '-t', sha]) !== 'tag') { return sha; }
		const rawResult = await git.run(['cat-file', 'tag', sha]);
		if (rawResult.exitCode !== 0 || rawResult.timedOut || rawResult.truncated || rawResult.stdout.includes('\ufffd')) {
			throw new GecoError('rejected', 'Could not safely read an annotated tag; nothing was rewritten.');
		}
		const raw = rawResult.stdout;
		const match = /^object ([0-9a-f]+)\n/.exec(raw);
		if (!match) { throw new GecoError('rejected', 'Could not parse an annotated tag; nothing was rewritten.'); }
		const target = await remap(match[1]!);
		if (target === match[1]) { cache.set(sha, sha); return sha; }
		// A signature covers the tag object, including its target. Never leave an
		// apparently signed tag with an invalid signature or silently discard it.
		if (/^-----BEGIN (?:PGP SIGNATURE|SSH SIGNATURE|SIGNED MESSAGE)-----$/m.test(raw)) {
			throw new GecoError('rejected', 'A tag on a rewritten commit is signed and cannot be moved without invalidating its signature.', 'Remove or replace the signed tag before reordering, then sign it again.');
		}
		const replacement = `object ${target}\n` + raw.slice(match[0].length);
		const newSha = await git.ok(['hash-object', '-t', 'tag', '-w', '--stdin'], { input: replacement });
		cache.set(sha, newSha);
		return newSha;
	};
	const updates: { ref: string; oldValue: string; value: string }[] = [];
	for (const line of listed.stdout.split('\n').filter(Boolean)) {
		const [ref, oldValue] = line.split('\0');
		if (!ref || !oldValue) { throw new GecoError('rejected', 'Could not read local tags; nothing was rewritten.'); }
		// Do not inspect or rewrite tags outside the affected commit set.
		const peel = await git.run(['rev-parse', '--verify', `${oldValue}^{commit}`]);
		if (peel.timedOut || peel.truncated) { throw new GecoError('rejected', 'Could not safely inspect local tags; nothing was rewritten.'); }
		const peeled = peel.exitCode === 0 ? peel.stdout.trim() : undefined;
		if (!peeled || !commits.has(peeled) || commits.get(peeled) === peeled) { continue; }
		const value = await remap(oldValue);
		if (value !== oldValue) { updates.push({ ref, oldValue, value }); }
	}
	return updates;
}

