/** Saved decisions use workspaceState for workspace/per-repository scopes and
 * globalState for the separate profile-wide scope. Neither is Settings Synced.
 * Existing workspace answers are never silently promoted to global consent.
 * Real paths identify repositories; an empty identity always fails closed.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import type * as vscode from 'vscode';
import {
	DIALOG_DECISIONS_STATE_KEY,
	decisionRepoKey,
	normalizeRepoKey,
	savedDecision,
	serializeDialogDecisions,
	withSavedDecision,
	withoutSavedDecision,
	type DialogDecisionId,
	type DialogDecisionMemory,
	type SavedAnswer,
	type DialogDecisionScope,
} from '../core/dialogDecisions';

/** The canonical key a repository path maps to in the decision store. */
export function canonicalRepoKey(repoPath: string): string {
	let resolved = repoPath;
	try {
		resolved = fs.realpathSync.native(repoPath);
	} catch {
		resolved = path.resolve(repoPath);
	}
	return normalizeRepoKey(resolved, { caseInsensitive: process.platform === 'win32' });
}

export class WorkspaceDialogDecisionStore implements DialogDecisionMemory {
	constructor(
		private readonly state: vscode.Memento,
		private readonly globalState: vscode.Memento,
		private readonly getScope: () => DialogDecisionScope,
		private readonly onChanged?: () => void,
	) {}

	/** The raw stored value (already safe to hand to the core helpers). */
	raw(): unknown {
		return this.activeState().get(DIALOG_DECISIONS_STATE_KEY);
	}

	private activeState(): vscode.Memento {
		return this.getScope() === 'global' ? this.globalState : this.state;
	}

	/** Map a repository path onto its storage key for the active scope. */
	private resolveKey(repoPath: string): string {
		const scope = this.getScope();
		return decisionRepoKey(scope === 'perRepository' ? canonicalRepoKey(repoPath) : repoPath, scope);
	}

	get(repoPath: string, id: DialogDecisionId): SavedAnswer | undefined {
		if (!repoPath.trim()) {
			return undefined;
		}
		return savedDecision(this.raw(), this.resolveKey(repoPath), id);
	}

	async save(repoPath: string, id: DialogDecisionId): Promise<void> {
		if (!repoPath.trim()) {
			throw new Error('no repository identity to save a decision for');
		}
		await this.activeState().update(DIALOG_DECISIONS_STATE_KEY, withSavedDecision(this.raw(), this.resolveKey(repoPath), id));
		this.onChanged?.();
	}

	async reset(repoPath: string, id: DialogDecisionId): Promise<void> {
		if (!repoPath.trim()) {
			return;
		}
		await this.activeState().update(DIALOG_DECISIONS_STATE_KEY, withoutSavedDecision(this.raw(), this.resolveKey(repoPath), id));
		this.onChanged?.();
	}

	/** Clear every bucket in the active storage (workspace or profile-global). */
	async clearAll(): Promise<void> {
		await this.activeState().update(DIALOG_DECISIONS_STATE_KEY, serializeDialogDecisions({}));
		this.onChanged?.();
	}
}
