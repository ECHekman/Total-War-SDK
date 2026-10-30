import * as os from 'node:os';
import * as vscode from 'vscode';

import { DbService } from './db/DbService';

const NEW_ISSUE = 'https://github.com/ECHekman/Total-War-SDK/issues/new';

/**
 * "TotalWar: Report a Problem…": opens the bug form on GitHub with the
 * versions filled in, and the log to copy from. Nothing is sent by itself.
 */
export async function reportIssue(context: vscode.ExtensionContext, db: DbService, log: vscode.LogOutputChannel): Promise<void> {
	let schema: string;
	try {
		schema = await db.describe();
	} catch (e) {
		schema = `not loaded: ${(e as Error).message}`;
	}
	const fields: Record<string, string> = {
		template: 'bug.yml',
		'extension-version': String(context.extension.packageJSON.version),
		'vscode-version': vscode.version,
		os: `${os.type()} ${os.release()} ${os.arch()}`,
		game: db.game,
		schema,
	};
	log.show(true);
	const open = 'Open GitHub';
	const choice = await vscode.window.showInformationMessage(
		'The bug form on GitHub opens with the versions filled in. Paste the relevant lines of the "Total War Modding Tools" output (now shown) into it.',
		open);
	if (choice === open) {
		await vscode.env.openExternal(vscode.Uri.parse(`${NEW_ISSUE}?${new URLSearchParams(fields).toString()}`));
	}
}
