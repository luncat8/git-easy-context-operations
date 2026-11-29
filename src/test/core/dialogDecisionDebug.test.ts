/**
 * The pasteable debug report: it must name the storage folder (so two
 * windows can be compared), every setting with where it is set, the
 * effective bucket key, the raw JSON verbatim and a keep/ignore verdict per
 * stored entry — everything needed to tell "different window" apart from
 * "stale policy version" and "mode off" in a chat.
 */
import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { formatDialogDecisionDebugReport, type DialogDecisionDebugInput } from '../../core/dialogDecisionDebug';
import { GLOBAL_DECISION_KEY, serializeDialogDecisions } from '../../core/dialogDecisions';

const base = (overrides: Partial<DialogDecisionDebugInput> = {}): DialogDecisionDebugInput => ({
	generatedAt: '2026-11-29T12:00:00.000Z',
	extensionVersion: '0.4.39',
	vscodeVersion: '1.103.0',
	platform: 'linux x64',
	workspaceName: 'demo',
	workspaceFile: undefined,
	workspaceFolders: ['/ws/demo'],
	storagePath: '/home/user/.config/Code/User/workspaceStorage/abc123',
	rememberDialogDecisions: { value: true, where: 'workspace' },
	rememberForceDialogDecisions: { value: true, where: 'default' },
	dialogDecisionScope: { value: 'global', where: 'default' },
	confirmDestructiveOperations: { value: true, where: 'default' },
	activeRepo: '/ws/demo/repo',
	effectiveKey: GLOBAL_DECISION_KEY,
	raw: undefined,
	...overrides,
});

describe('dialog decisions debug report', () => {
	it('names the storage folder, the settings sources and the effective bucket', () => {
		const report = formatDialogDecisionDebugReport(base());
		assert.match(report, /storage folder\s+\/home\/user\/.*workspaceStorage\/abc123/);
		assert.match(report, /global scope uses profile-global state/);
		assert.match(report, /geco\.rememberDialogDecisions\s+= true\s+\[workspace\]/);
		assert.match(report, /geco\.rememberForceDialogDecisions\s+= true\s+\[default\]/);
		assert.match(report, /geco\.dialogDecisionScope\s+= global\s+\[default\]/);
		assert.match(report, /effective bucket\s+: __geco_global__/);
		assert.match(report, /folder workspace/, 'a folder workspace says so');
		assert.match(report, /extension 0\.4\.39 \| VS Code 1\.103\.0 \| linux x64/);
	});

	it('reports the active state store for global and workspace scopes', () => {
		const globalReport = formatDialogDecisionDebugReport(base());
		assert.match(globalReport, /global — one bucket across workspaces in this profile/);
		assert.match(globalReport, /Stored value \(globalState key/);
		const workspaceReport = formatDialogDecisionDebugReport(base({
			dialogDecisionScope: { value: 'workspace', where: 'default' },
		}));
		assert.match(workspaceReport, /workspace — one bucket for every repository in this workspace/);
		assert.match(workspaceReport, /Stored value \(workspaceState key/);
	});

	it('reports a .code-workspace file when there is one', () => {
		const report = formatDialogDecisionDebugReport(base({
			workspaceFile: '/ws/demo.code-workspace',
			workspaceFolders: ['/ws/demo', '/ws/lib'],
		}));
		assert.match(report, /workspace file\s+\/ws\/demo\.code-workspace/);
		assert.match(report, /folders\s+\/ws\/demo, \/ws\/lib/);
	});

	it('prints the raw stored value verbatim', () => {
		const raw = serializeDialogDecisions({
			[GLOBAL_DECISION_KEY]: { 'reword.rename': { answer: 'yes', policyVersion: 1 as const } },
		});
		const report = formatDialogDecisionDebugReport(base({ raw }));
		assert.match(report, /"version": 1/);
		assert.match(report, /"reword\.rename"/);
		assert.match(report, /"policyVersion": 1/);
	});

	it('flags a stale policyVersion as IGNORE and keeps a current one', () => {
		const raw = serializeDialogDecisions({
			[GLOBAL_DECISION_KEY]: {
				'reword.rename': { answer: 'yes', policyVersion: 1 as const },
				'fastForward.move': { answer: 'yes', policyVersion: 1 as const },
			},
		});
		const report = formatDialogDecisionDebugReport(base({ raw }));
		assert.match(report, /KEEP\s+reword\.rename\s+answer=yes/);
		assert.match(report, /IGNORE\s+fastForward\.move\s+stored policyVersion 1 but the current one is 2/);
		// The stale answer is not kept, so the row is Default again.
		assert.doesNotMatch(report, /\[enabled\] Fast-Forward/);
		assert.match(report, /\[enabled\] Rename Commit Message/);
	});

	it('says when nothing has ever been saved', () => {
		const report = formatDialogDecisionDebugReport(base());
		assert.match(report, /\(not set — nothing has been saved in this storage\)/);
		assert.match(report, /nothing stored yet under this key/);
		assert.match(report, /\(none — every row is Default, so no dialog is skipped\)/);
	});

	it('marks a saved row inactive while the master switch is off', () => {
		const raw = serializeDialogDecisions({
			[GLOBAL_DECISION_KEY]: { 'reword.rename': { answer: 'yes', policyVersion: 1 as const } },
		});
		const report = formatDialogDecisionDebugReport(base({
			raw,
			rememberDialogDecisions: { value: false, where: 'workspace' },
		}));
		assert.match(report, /\[inactive\] Rename Commit Message — Saved — inactive: mode disabled/);
	});

	it('reports perRepository scope with the repository bucket', () => {
		const report = formatDialogDecisionDebugReport(base({
			dialogDecisionScope: { value: 'perRepository', where: 'user' },
			effectiveKey: '/ws/demo/repo',
		}));
		assert.match(report, /scope\s+: perRepository — one bucket per repository in this workspace/);
		assert.match(report, /effective bucket\s+: \/ws\/demo\/repo/);
		assert.match(report, /geco\.dialogDecisionScope\s+= perRepository\s+\[user\]/);
	});

	it('reports when no bucket can be resolved at all', () => {
		const report = formatDialogDecisionDebugReport(base({
			dialogDecisionScope: { value: 'perRepository', where: 'default' },
			activeRepo: undefined,
			effectiveKey: undefined,
		}));
		assert.match(report, /effective bucket\s+: \(none — no active repository/);
		assert.match(report, /\(skipped — no active repository\)/);
	});

	it('surfaces a broken top-level format version instead of showing empty buckets', () => {
		const report = formatDialogDecisionDebugReport(base({ raw: { version: 7, byRepo: {} } }));
		assert.match(report, /stored format version is 7, expected 1/);
	});
});
