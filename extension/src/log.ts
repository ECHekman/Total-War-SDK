import * as vscode from 'vscode';

const SHOW_LOG = 'Show Log';

/** The "Total War Modding Tools" output, shared by every feature. */
export function createLog(): vscode.LogOutputChannel {
	return vscode.window.createOutputChannel('Total War Modding Tools', { log: true });
}

/** Logs an error (with its stack) and shows its message with a button that opens the log. */
export function reportError(log: vscode.LogOutputChannel, e: unknown): void {
	const error = e instanceof Error ? e : new Error(String(e));
	log.error(error);
	void vscode.window.showErrorMessage(error.message, SHOW_LOG).then((choice) => {
		if (choice === SHOW_LOG) {
			log.show(true);
		}
	});
}
