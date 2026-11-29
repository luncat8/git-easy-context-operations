/**
 * The pasteable debug report behind "Git Easy Ops: Debug Saved Dialog
 * Decisions...". Pure formatting: the VS Code layer gathers the facts
 * (settings, storage folder, raw workspace state) and this module turns
 * them into one block of text a user can drop into a chat when a saved
 * "(always)" answer seems to have no effect.
 *
 * The report answers, in order:
 *   - which workspace's storage this window reads (and how that differs
 *     from other windows),
 *   - whether the master switch, the force gate and the scope are on, and
 *     where each value is set (user / workspace / default),
 *   - which bucket key dialogs actually read right now,
 *   - the raw stored JSON verbatim,
 *   - a keep/ignore verdict for every stored entry (stale policyVersion,
 *     unknown id, junk shape, ...), and
 *   - the rows the management view would show for the effective bucket.
 */
import {
	DIALOG_DECISIONS_STATE_KEY,
	dialogDecisionRows,
	explainStoredDecisions,
} from './dialogDecisions';
import type { StorageScope } from './config';

/** One setting's effective value plus where it comes from. */
export interface SettingFact<T> {
	value: T;
	/** `user` | `workspace` | `workspace folder` | `default`. */
	where: string;
}

export interface DialogDecisionDebugInput {
	generatedAt: string;
	extensionVersion: string;
	vscodeVersion: string;
	platform: string;
	workspaceName: string | undefined;
	/** The `.code-workspace` file, or undefined for a plain folder workspace. */
	workspaceFile: string | undefined;
	workspaceFolders: readonly string[];
	/** `context.storageUri.fsPath` — the folder holding this workspace's state. */
	storagePath: string | undefined;
	rememberDialogDecisions: SettingFact<boolean>;
	rememberForceDialogDecisions: SettingFact<boolean>;
	dialogDecisionScope: SettingFact<StorageScope>;
	confirmDestructiveOperations: SettingFact<boolean>;
	activeRepo: string | undefined;
	/** The bucket dialogs read right now; undefined when none can be resolved. */
	effectiveKey: string | undefined;
	raw: unknown;
}

const RULE = '------------------------------------------------------------------------';

function pad(label: string, width = 33): string {
	return label.padEnd(width);
}

function settingLine(key: string, fact: SettingFact<unknown>): string {
	return `  ${pad(key)} = ${String(fact.value)}  [${fact.where}]`;
}

function formatRaw(raw: unknown): string[] {
	if (raw === undefined) {
		return ['  (not set — nothing has ever been saved in this workspace)'];
	}
	try {
		return JSON.stringify(raw, null, 2).split('\n').map((line) => `  ${line}`);
	} catch {
		return [`  (unserialisable value: ${String(raw)})`];
	}
}

export function formatDialogDecisionDebugReport(input: DialogDecisionDebugInput): string {
	const lines: string[] = [];
	lines.push('Git Easy Ops — saved dialog decisions debug report');
	lines.push(`generated ${input.generatedAt} | extension ${input.extensionVersion} | VS Code ${input.vscodeVersion} | ${input.platform}`);
	lines.push(RULE);
	lines.push('How this state is scoped');
	lines.push('  * Saved answers live in the workspaceState of THIS workspace only.');
	lines.push('  * A window opened on a different folder (or a different .code-workspace');
	lines.push('    file) has its own storage — decisions never cross between them.');
	lines.push('  * Two windows on the SAME workspace share one state.vscdb on disk, but');
	lines.push('    each window keeps its own in-memory copy until it reloads: a decision');
	lines.push('    saved in one window appears in the other only after a reload, and a');
	lines.push('    save from a stale window can overwrite the other one.');
	lines.push('  * Scope "global" means one bucket for every repository in this');
	lines.push('    workspace — never across windows, workspaces or machines.');
	lines.push(RULE);
	lines.push('Workspace');
	lines.push(`  ${pad('name')} ${input.workspaceName ?? '(none)'}`);
	lines.push(`  ${pad('workspace file')} ${input.workspaceFile ?? '(folder workspace — no .code-workspace file)'}`);
	lines.push(`  ${pad('folders')} ${input.workspaceFolders.length ? input.workspaceFolders.join(', ') : '(none)'}`);
	lines.push(`  ${pad('storage folder')} ${input.storagePath ?? '(none)'}`);
	lines.push('    ^ compare this line between windows: the same path means the same');
	lines.push('      decisions, a different path means different decisions.');
	lines.push('');
	lines.push('Settings (effective value, and where it is set)');
	lines.push(settingLine('geco.rememberDialogDecisions', input.rememberDialogDecisions));
	lines.push(settingLine('geco.rememberForceDialogDecisions', input.rememberForceDialogDecisions));
	lines.push(settingLine('geco.dialogDecisionScope', input.dialogDecisionScope));
	lines.push(settingLine('geco.confirmDestructiveOperations', input.confirmDestructiveOperations));
	lines.push('');
	lines.push("This window's decision key");
	lines.push(`  ${pad('scope', 19)}: ${input.dialogDecisionScope.value === 'global' ? 'global — one bucket for every repository in this workspace' : 'perRepository — one bucket per repository'}`);
	lines.push(`  ${pad('active repository', 19)}: ${input.activeRepo ?? '(none)'}`);
	if (input.effectiveKey) {
		lines.push(`  ${pad('effective bucket', 19)}: ${input.effectiveKey}`);
	} else {
		lines.push(`  ${pad('effective bucket', 19)}: (none — no active repository; decisions cannot be read or written)`);
	}
	lines.push('');
	lines.push(`Stored value (workspaceState key "${DIALOG_DECISIONS_STATE_KEY}")`);
	lines.push(...formatRaw(input.raw));
	lines.push('');
	lines.push('What the parser keeps — every bucket, every entry');
	const report = explainStoredDecisions(input.raw);
	if (report.problem) {
		lines.push(`  ${report.problem}`);
	}
	const byBucket = new Map<string, typeof report.entries>();
	for (const entry of report.entries) {
		const bucket = byBucket.get(entry.repoKey) ?? [];
		bucket.push(entry);
		byBucket.set(entry.repoKey, bucket);
	}
	for (const [repoKey, entries] of byBucket) {
		lines.push(`  ${repoKey}:`);
		for (const entry of entries) {
			lines.push(`    ${entry.kept ? 'KEEP  ' : 'IGNORE'}  ${entry.id.padEnd(34)} ${entry.detail}`);
		}
	}
	if (!report.problem && report.entries.length === 0) {
		lines.push('  (the stored object holds no entries)');
	}
	if (byBucket.size > 0) {
		lines.push('  Only the effective bucket is read with the current scope; the others');
		lines.push('  become active if the scope setting changes.');
	}
	lines.push('');
	lines.push('Saved rows in the effective bucket (what the management view shows)');
	if (!input.effectiveKey) {
		lines.push('  (skipped — no active repository)');
	} else {
		const rows = dialogDecisionRows(
			input.raw,
			input.effectiveKey,
			input.rememberDialogDecisions.value,
			input.rememberForceDialogDecisions.value,
		).filter((row) => row.saved);
		if (rows.length === 0) {
			lines.push('  (none — every row is Default, so no dialog is skipped)');
		}
		for (const row of rows) {
			lines.push(`  [${row.state}] ${row.def.action} — ${row.stateLabel}`);
		}
	}
	return lines.join('\n');
}
