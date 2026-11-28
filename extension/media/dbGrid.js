// The DB table grid, shared by the Game Database viewer ("view" mode: an
// effective table, read-only) and the DB file editor ("edit" mode: one table
// fragment). The extension owns the data: edits are posted to it, and it sends
// the rows back.
// @ts-check
(function () {
	// eslint-disable-next-line no-undef
	const vscode = acquireVsCodeApi();
	const ROW = 23, OVERSCAN = 20;

	/** @type {any} */
	let data;
	/** @type {any[]} */
	let view = [];
	let sortCol = -1, sortDir = 1;
	/** @type {string[]} */
	let colFilters = [];
	/** @type {number[]} column order: key columns first */
	let order = [];
	/** @typedef {{ row: number, col: number }} Cell model row index and column */
	/**
	 * The active cell (where editing and typing go), and the selected range:
	 * the rectangle between `anchor` and `extent` in display order. Usually the
	 * anchor is the active cell; `anchor.row < 0` means no range.
	 * @type {Cell}
	 */
	let focus = { row: -1, col: -1 };
	/** @type {Cell} */
	let anchor = { row: -1, col: -1 };
	/** @type {Cell} */
	let extent = { row: -1, col: -1 };
	/** Rows added with Ctrl+click, besides the range's rows. */
	const extra = new Set();
	/** Selected rows (model indices): the range's rows and `extra`. Derived by syncSelected. */
	const selected = new Set();
	/** model row index -> position in `view`; column -> position in `order`. */
	let rowPos = new Map();
	/** @type {number[]} */
	let colPos = [];
	/** Position of the active row when last seen, to stay near it when it is filtered out. */
	let lastFocusPos = 0;
	/** Scroll to the active cell once the rows sent with it are shown. */
	let revealFocus = false;
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let noticeTimer;
	/** @type {{ row: number, col: number } | undefined} */
	let editing;
	/** table -> Set of keys, for reference columns (marks unknown values). */
	const refKeys = new Map();
	/** "table|lookup" -> { options: {key, label}[] } or { error }: the choices of a reference column. */
	const refOptions = new Map();
	const requested = new Set();
	/** Redraws the open dropdown when its options arrive. */
	/** @type {(() => void) | undefined} */
	let onOptions;
	const optionsKey = (/** @type {any} */ c) => c.refTable + '|' + (c.lookup || []).join(',');

	const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
	const scroll = $('scroll');
	const thead = /** @type {HTMLElement} */ (document.querySelector('thead'));
	const tbody = /** @type {HTMLElement} */ (document.querySelector('tbody'));
	const editMode = () => data && data.mode === 'edit' && !data.readOnly;

	function text(/** @type {any} */ v) {
		return v === null || v === undefined ? '' : typeof v === 'number' && !Number.isInteger(v) ? String(Math.round(v * 10000) / 10000) : String(v);
	}
	function esc(/** @type {string} */ s) {
		return s.replace(/[&<>"]/g, (c) => /** @type {any} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
	}
	const isBool = (/** @type {any} */ c) => c.fieldType === 'Boolean';
	const isInt = (/** @type {any} */ c) => /I16|I32|I64/.test(c.fieldType);
	const isFloat = (/** @type {any} */ c) => /F32|F64/.test(c.fieldType);
	const editable = (/** @type {any} */ c) => !/^Sequence/.test(c.fieldType);

	/** Parses typed text for a column; undefined when invalid (mirrors dbTableModel.parseValue). */
	function parse(/** @type {any} */ c, /** @type {string} */ t) {
		const s = t.trim();
		if (isBool(c)) return /^(true|1|yes)$/i.test(s) ? true : /^(false|0|no|)$/i.test(s) ? false : undefined;
		if (isInt(c)) return /^-?\d+$/.test(s) ? Number(s) : undefined;
		if (isFloat(c)) return s !== '' && Number.isFinite(Number(s)) ? Number(s) : undefined;
		return t;
	}

	function sideColumn() {
		if (data.mode === 'edit') return 'effect';
		return /** @type {HTMLInputElement} */ ($('showSource')).checked ? 'source' : '';
	}

	function header() {
		order = data.columns.map((/** @type {any} */ _c, /** @type {number} */ i) => i)
			.sort((/** @type {number} */ a, /** @type {number} */ b) => (data.columns[b].isKey - data.columns[a].isKey) || a - b);
		colPos = [];
		order.forEach((col, p) => { colPos[col] = p; });
		const side = sideColumn();
		const names = order.map((i) => {
			const c = data.columns[i];
			const arrow = sortCol === i ? (sortDir > 0 ? ' ▲' : ' ▼') : '';
			const title = esc(c.fieldType + (c.refTable ? ' → ' + c.refTable + '.' + c.refColumn : '') + (c.description ? '\n' + c.description : ''));
			return '<th data-col="' + i + '" title="' + title + '"' + (c.isKey ? ' class="key"' : '') + '>' + esc(c.name) + arrow + '</th>';
		}).join('') + (side ? '<th data-col="-2">' + side + '</th>' : '');
		const filters = order.map((i) => '<th' + (data.columns[i].isKey ? ' class="key"' : '') + '><input data-col="' + i + '" value="' + esc(colFilters[i] || '') + '" placeholder="filter"></th>').join('')
			+ (side ? '<th></th>' : '');
		thead.innerHTML = '<tr class="names">' + names + '</tr><tr class="filters">' + filters + '</tr>';
	}

	function effectText(/** @type {any} */ e) {
		if (!e) return '';
		const where = e.other ? e.other.pack + '/' + e.other.path : '';
		switch (e.kind) {
			case 'new': return 'new row';
			case 'wins': return 'overrides ' + where;
			case 'loses': return 'loses to ' + where;
			case 'duplicate': return 'duplicate key: an earlier row wins';
		}
		return '';
	}

	function apply() {
		const f = /** @type {HTMLInputElement} */ ($('filter')).value.toLowerCase();
		const only = data.mode === 'view' && /** @type {HTMLInputElement} */ ($('onlyOverridden')).checked;
		view = data.rows.filter((/** @type {any} */ r) => {
			if (only && !r.overridden.length) return false;
			if (f && !r.values.some((/** @type {any} */ v) => text(v).toLowerCase().includes(f)) && !(r.source || '').toLowerCase().includes(f)) return false;
			for (const i in colFilters) {
				const cf = colFilters[i];
				if (cf && !text(r.values[i]).toLowerCase().includes(cf)) return false;
			}
			return true;
		});
		if (sortCol >= 0) {
			view.sort((a, b) => {
				const x = a.values[sortCol], y = b.values[sortCol];
				return (typeof x === 'number' && typeof y === 'number' ? x - y : text(x).localeCompare(text(y))) * sortDir;
			});
		}
		rowPos = new Map(view.map((r, p) => [r.index, p]));
		// Keep the active cell on a shown row: the nearest one when its row is filtered out.
		if (focus.row >= 0 && !rowPos.has(focus.row)) {
			if (view.length) collapse({ row: view[Math.min(lastFocusPos, view.length - 1)].index, col: focus.col });
			else collapse({ row: -1, col: -1 });
		}
		syncSelected();
		const info = view.length + ' of ' + data.rows.length + ' rows, ' + data.columns.length + ' columns';
		$('info').textContent = data.mode === 'view' ? info + ', ' + data.fragments.length + ' fragment(s)' : info + (data.version !== undefined ? ', version ' + data.version : '');
		$('info').title = data.mode === 'view' ? 'Fragments in load order (the first one with a key wins):\n' + data.fragments.join('\n') : '';
		render(true);
	}

	function cellHtml(/** @type {any} */ r, /** @type {number} */ i, /** @type {Bounds | undefined} */ b, /** @type {number} */ p) {
		const c = data.columns[i], v = r.values[i];
		const cls = [c.isKey ? 'key' : '', typeof v === 'number' ? 'num' : '', c.refTable && v ? 'ref' : ''];
		let title = text(v);
		if (c.refTable && v) {
			cls.push('link');
			const keys = refKeys.get(c.refTable);
			if (editMode() && keys && !keys.has(text(v))) {
				cls.push('unknown');
				title += '\n(not a key of ' + c.refTable + ')';
			}
		}
		const e = data.effects && data.effects[r.index];
		if (e && e.changed && e.changed[i] !== undefined) {
			cls.push('changed');
			title += '\nwas ' + e.changed[i] + ' in ' + e.other.pack + '/' + e.other.path;
		}
		if (focus.row === r.index && focus.col === i) cls.push('focused');
		else if (inRange(b, p, i)) cls.push('inrange');
		const c2 = cls.filter(Boolean).join(' ');
		return '<td data-col="' + i + '"' + (c2 ? ' class="' + c2 + '"' : '') + ' title="' + esc(title) + '">' + esc(text(v)) + '</td>';
	}

	function render(/** @type {boolean} */ reset) {
		if (editing) return; // keep the input; rendered again when the edit ends
		if (reset) scroll.scrollTop = Math.min(scroll.scrollTop, view.length * ROW);
		const first = Math.max(0, Math.floor(scroll.scrollTop / ROW) - OVERSCAN);
		const last = Math.min(view.length, Math.ceil((scroll.scrollTop + scroll.clientHeight) / ROW) + OVERSCAN);
		const side = sideColumn();
		const cols = order.length + (side ? 1 : 0);
		// Spacer rows stand in for the rows outside the viewport (heights set below: CSP forbids inline styles).
		const spacer = (/** @type {number} */ n) => '<tr class="spacer" data-h="' + n * ROW + '"><td colspan="' + cols + '"></td></tr>';
		let html = first ? spacer(first) : '';
		const b = bounds();
		for (let p = first; p < last; p++) {
			const r = view[p];
			const cls = [r.overridden && r.overridden.length ? 'over' : '', selected.has(r.index) ? 'selected' : ''].filter(Boolean).join(' ');
			html += '<tr data-pos="' + p + '"' + (cls ? ' class="' + cls + '"' : '') + '>';
			for (const i of order) html += cellHtml(r, i, b, p);
			if (side === 'source') {
				const t = r.overridden.length ? r.source + ' (overrides ' + r.overridden.join(', ') + ')' : r.source;
				html += '<td class="src" title="' + esc(t) + '">' + esc(t) + '</td>';
			} else if (side === 'effect') {
				const e = data.effects && data.effects[r.index];
				const t = effectText(e);
				html += '<td class="effect ' + (e ? e.kind : '') + '" title="' + esc(t) + '">' + esc(t) + '</td>';
			}
			html += '</tr>';
		}
		if (last < view.length) html += spacer(view.length - last);
		tbody.innerHTML = html;
		tbody.querySelectorAll('tr.spacer').forEach((tr) => { /** @type {HTMLElement} */ (tr).style.height = /** @type {HTMLElement} */ (tr).dataset.h + 'px'; });
		updateButtons();
	}

	/** Updates the selected rows and focused cell in place. */
	function refreshSelection() {
		const b = bounds();
		for (const tr of tbody.querySelectorAll('tr[data-pos]')) {
			const p = Number(/** @type {HTMLElement} */ (tr).dataset.pos);
			const r = view[p];
			tr.classList.toggle('selected', selected.has(r.index));
			for (const td of tr.querySelectorAll('td[data-col]')) {
				const col = Number(/** @type {HTMLElement} */ (td).dataset.col);
				const isFocus = focus.row === r.index && focus.col === col;
				td.classList.toggle('focused', isFocus);
				td.classList.toggle('inrange', !isFocus && inRange(b, p, col));
			}
		}
		updateButtons();
	}

	// ---- selection ------------------------------------------------------------

	/** @typedef {{ r0: number, r1: number, c0: number, c1: number }} Bounds the range in display positions */

	/** The range in display positions; undefined when there is none or a corner is not shown. */
	function bounds() {
		if (anchor.row < 0) return undefined;
		const ar = rowPos.get(anchor.row), er = rowPos.get(extent.row);
		const ac = colPos[anchor.col], ec = colPos[extent.col];
		if (ar === undefined || er === undefined || ac === undefined || ec === undefined) return undefined;
		return { r0: Math.min(ar, er), r1: Math.max(ar, er), c0: Math.min(ac, ec), c1: Math.max(ac, ec) };
	}

	/** Whether a cell is in a range of more than one cell (a single cell shows as the active one). */
	function inRange(/** @type {Bounds | undefined} */ b, /** @type {number} */ p, /** @type {number} */ col) {
		if (!b || (b.r0 === b.r1 && b.c0 === b.c1)) return false;
		const c = colPos[col];
		return p >= b.r0 && p <= b.r1 && c >= b.c0 && c <= b.c1;
	}

	/** The cells of the range (the active cell when there is no range), row by row in display order. */
	function rangeCells() {
		const b = bounds();
		if (!b) return focus.row >= 0 && rowPos.has(focus.row) ? [[{ ...focus }]] : [];
		/** @type {Cell[][]} */
		const rows = [];
		for (let p = b.r0; p <= b.r1; p++) {
			const line = [];
			for (let c = b.c0; c <= b.c1; c++) line.push({ row: view[p].index, col: order[c] });
			rows.push(line);
		}
		return rows;
	}

	function syncSelected() {
		selected.clear();
		for (const i of extra) selected.add(i);
		const b = bounds();
		if (b) for (let p = b.r0; p <= b.r1; p++) selected.add(view[p].index);
		const fp = rowPos.get(focus.row);
		if (fp !== undefined) lastFocusPos = fp;
	}

	/** Makes a cell the active one and the whole range. */
	function collapse(/** @type {Cell} */ cell) {
		focus = { ...cell };
		anchor = { ...cell };
		extent = { ...cell };
		extra.clear();
	}

	/** The cell at a display position, clamped to the grid. */
	function cellAt(/** @type {number} */ p, /** @type {number} */ c) {
		p = Math.max(0, Math.min(view.length - 1, p));
		c = Math.max(0, Math.min(order.length - 1, c));
		return { row: view[p].index, col: order[c] };
	}

	/**
	 * Moves to a display position: the active cell, or with `extend` the far
	 * corner of the range (the active cell stays), and scrolls it into view.
	 */
	function moveTo(/** @type {number} */ p, /** @type {number} */ c, /** @type {boolean} */ extend) {
		if (!view.length || !order.length) return;
		const cell = cellAt(p, c);
		if (extend && anchor.row >= 0) {
			extent = cell;
			extra.clear();
		} else {
			collapse(cell);
		}
		syncSelected();
		reveal(cell);
		refreshSelection();
	}

	/** Moves by rows and columns from the active cell (or from the range's far corner, with `extend`). */
	function moveBy(/** @type {number} */ dr, /** @type {number} */ dc, /** @type {boolean} */ extend) {
		const from = extend && anchor.row >= 0 ? extent : focus;
		const p = rowPos.get(from.row), c = colPos[from.col];
		if (p === undefined || c === undefined) { moveTo(0, 0, false); return; }
		moveTo(p + dr, c + dc, extend);
	}

	/** Tab order: along the row, then on to the next (or previous) row. */
	function tabMove(/** @type {number} */ dir) {
		const p = rowPos.get(focus.row), c = colPos[focus.col];
		if (p === undefined || c === undefined) { moveTo(0, 0, false); return; }
		let np = p, nc = c + dir;
		if (nc >= order.length) {
			if (p < view.length - 1) { np++; nc = 0; } else nc = order.length - 1;
		} else if (nc < 0) {
			if (p > 0) { np--; nc = order.length - 1; } else nc = 0;
		}
		moveTo(np, nc, false);
	}

	/** Scrolls a cell into view, below the sticky header and right of the sticky key column. */
	function reveal(/** @type {Cell} */ cell) {
		const p = rowPos.get(cell.row);
		if (p === undefined) return;
		const head = thead.offsetHeight;
		const top = p * ROW;
		if (top < scroll.scrollTop) scroll.scrollTop = top;
		else if (head + top + ROW > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = head + top + ROW - scroll.clientHeight;
		// Draw the rows now: the target row may not have been drawn yet.
		render(false);
		const td = cellElement(cell);
		if (!td) return;
		let sticky = 0;
		if (!data.columns[cell.col].isKey && td.parentElement) {
			for (const k of /** @type {NodeListOf<HTMLElement>} */ (td.parentElement.querySelectorAll('td.key'))) sticky = Math.max(sticky, k.offsetWidth);
		}
		if (td.offsetLeft < scroll.scrollLeft + sticky) scroll.scrollLeft = Math.max(0, td.offsetLeft - sticky);
		else if (td.offsetLeft + td.offsetWidth > scroll.scrollLeft + scroll.clientWidth) scroll.scrollLeft = td.offsetLeft + td.offsetWidth - scroll.clientWidth;
	}

	/** The drawn table cell of a model cell, if it is drawn. */
	function cellElement(/** @type {Cell} */ cell) {
		const p = rowPos.get(cell.row);
		if (p === undefined) return undefined;
		const tr = tbody.querySelector('tr[data-pos="' + p + '"]');
		return /** @type {HTMLElement | null} */ (tr && tr.querySelector('td[data-col="' + cell.col + '"]')) || undefined;
	}

	function updateButtons() {
		if (data.mode !== 'edit') return;
		const ro = !editMode();
		for (const id of ['add', 'import']) /** @type {HTMLButtonElement} */ ($(id)).disabled = ro;
		for (const id of ['duplicate', 'delete']) /** @type {HTMLButtonElement} */ ($(id)).disabled = ro || selected.size === 0;
	}

	function rowAt(/** @type {Element} */ el) {
		const tr = el.closest('tr[data-pos]');
		return tr ? view[Number(/** @type {HTMLElement} */ (tr).dataset.pos)] : undefined;
	}

	/** Asks the extension for the choices of a reference column (once). */
	function needOptions(/** @type {any} */ c) {
		const k = optionsKey(c);
		if (!refOptions.has(k) && !requested.has(k)) {
			requested.add(k);
			vscode.postMessage({ type: 'refKeys', table: c.refTable, lookup: c.lookup });
		}
	}

	/**
	 * A list of choices under a cell being edited: the referenced table's keys
	 * (with their lookup text), filtered by what is typed.
	 */
	function dropdown(/** @type {any} */ c, /** @type {HTMLInputElement} */ input, /** @type {Element} */ td, /** @type {(v: string, move: number) => void} */ choose) {
		const box = document.createElement('div');
		box.className = 'options';
		document.body.appendChild(box);
		let active = -1;
		/** Filter only once something is typed: at first, show every choice with the current one active. */
		let typed = false;
		let scrolled = false;
		/** @type {{key: string, label: string}[]} */
		let shown = [];
		const place = () => {
			const r = td.getBoundingClientRect();
			box.style.left = r.left + 'px';
			box.style.minWidth = Math.max(r.width, 260) + 'px';
			const below = window.innerHeight - r.bottom;
			if (below < 160 && r.top > below) {
				box.style.top = '';
				box.style.bottom = (window.innerHeight - r.top) + 'px';
				box.style.maxHeight = Math.min(300, r.top - 8) + 'px';
			} else {
				box.style.bottom = '';
				box.style.top = r.bottom + 'px';
				box.style.maxHeight = Math.min(300, below - 8) + 'px';
			}
		};
		const draw = () => {
			const entry = refOptions.get(optionsKey(c));
			if (!entry) {
				box.innerHTML = '<div class="note">Loading the keys of ' + esc(c.refTable) + '…</div>';
				shown = [];
			} else if (entry.error) {
				box.innerHTML = '<div class="note">No choices: ' + esc(entry.error) + '</div>';
				shown = [];
			} else {
				const q = typed ? input.value.toLowerCase() : '';
				const matching = q ? entry.options.filter((/** @type {any} */ o) => o.key.toLowerCase().includes(q) || o.label.toLowerCase().includes(q)) : entry.options;
				// Unfiltered, keep the current value in the list even when it is far down.
				const limit = q ? 200 : Math.max(200, matching.findIndex((/** @type {any} */ o) => o.key === input.value) + 50);
				shown = matching.slice(0, limit);
				const more = matching.length - shown.length;
				if (!typed && active < 0) active = shown.findIndex((o) => o.key === input.value);
				active = Math.min(active, shown.length - 1);
				box.innerHTML = shown.map((o, i) => '<div class="option' + (i === active ? ' active' : '') + (o.key === input.value ? ' current' : '') + '" data-i="' + i + '">'
					+ '<span class="okey">' + esc(o.key) + '</span>' + (o.label ? '<span class="olabel">' + esc(o.label) + '</span>' : '') + '</div>').join('')
					+ (shown.length ? '' : '<div class="note">No keys of ' + esc(c.refTable) + ' match</div>')
					+ (more > 0 ? '<div class="note">' + more + ' more: type to narrow down</div>' : '');
			}
			place();
			if (!scrolled && active >= 0) {
				scrolled = true;
				const el = box.querySelector('.option.active');
				if (el) el.scrollIntoView({ block: 'center' });
			}
		};
		const scrollToActive = () => {
			const el = box.querySelector('.option.active');
			if (el) el.scrollIntoView({ block: 'nearest' });
		};
		box.addEventListener('mousedown', (e) => {
			// Keep the focus in the input; pick on mouse down.
			e.preventDefault();
			const el = /** @type {HTMLElement} */ (e.target).closest('.option');
			if (el) choose(shown[Number(/** @type {HTMLElement} */ (el).dataset.i)].key, 0);
		});
		input.addEventListener('input', () => { typed = true; active = -1; draw(); });
		onOptions = draw;
		draw();
		return {
			/** Handles a key; true when it was used to move in the list or pick (Enter picks and moves down, Shift+Enter up). */
			key(/** @type {KeyboardEvent} */ e) {
				if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.ctrlKey && !e.metaKey) {
					e.preventDefault();
					if (shown.length) active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
					draw();
					scrollToActive();
					return true;
				}
				if (e.key === 'Enter' && active >= 0 && shown[active]) {
					e.preventDefault();
					choose(shown[active].key, e.shiftKey ? -1 : 1);
					return true;
				}
				return false;
			},
			close() {
				onOptions = undefined;
				box.remove();
			},
		};
	}

	// ---- editing ------------------------------------------------------------

	/**
	 * Edits a cell in place. A Boolean toggles instead, unless `initial` (a
	 * typed character) is given: then, as for any type, the value is replaced
	 * by what is typed, and the arrow keys save and move (Excel's "enter" mode).
	 */
	function startEdit(/** @type {number} */ index, /** @type {number} */ col, /** @type {string | undefined} */ initial) {
		const c = data.columns[col];
		if (!editMode() || !editable(c)) return;
		const r = data.rows.find((/** @type {any} */ x) => x.index === index);
		if (isBool(c) && initial === undefined) {
			post({ type: 'set', row: index, col, value: !r.values[col] });
			return;
		}
		reveal({ row: index, col });
		const td = cellElement({ row: index, col });
		if (!td) return;
		editing = { row: index, col };
		td.classList.add('editing');
		const input = document.createElement('input');
		input.value = initial === undefined ? text(r.values[col]) : initial;
		td.textContent = '';
		td.appendChild(input);
		input.focus();
		if (initial === undefined) input.select();
		else input.setSelectionRange(input.value.length, input.value.length);
		const typing = initial !== undefined;
		let done = false;
		/** @type {ReturnType<typeof dropdown> | undefined} */
		let list;
		/** Ends the edit (saving it, when `commit` and valid), then runs `then` (a move). */
		const finish = (/** @type {boolean} */ commit, /** @type {(() => void) | undefined} */ then) => {
			if (done) return;
			const value = parse(c, input.value);
			if (commit && value === undefined) {
				input.classList.add('invalid');
				input.title = 'Not a valid ' + c.fieldType;
				return;
			}
			done = true;
			editing = undefined;
			if (list) list.close();
			if (commit && value !== r.values[col]) post({ type: 'set', row: index, col, value });
			render(false);
			scroll.focus();
			if (then) then();
		};
		const down = (/** @type {boolean} */ up) => () => moveBy(up ? -1 : 1, 0, false);
		if (c.refTable) {
			needOptions(c);
			list = dropdown(c, input, td, (v, move) => { input.value = v; finish(true, move ? down(move < 0) : undefined); });
		}
		input.addEventListener('keydown', (e) => {
			const mod = e.ctrlKey || e.metaKey;
			// Let VS Code have its shortcuts (save, command palette...), but keep
			// undo, redo and the clipboard in the input, not on the document.
			if (!mod || /^[acvxyz]$/i.test(e.key)) e.stopPropagation();
			if (list && list.key(e)) return;
			if (e.key === 'Enter') { e.preventDefault(); finish(true, down(e.shiftKey)); }
			else if (e.key === 'Escape') { e.preventDefault(); finish(false, undefined); }
			else if (e.key === 'Tab') { e.preventDefault(); finish(true, () => tabMove(e.shiftKey ? -1 : 1)); }
			else if (typing && !mod && /^Arrow/.test(e.key)) {
				e.preventDefault();
				const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[/** @type {'ArrowUp'} */ (e.key)];
				finish(true, () => moveBy(d[0], d[1], false));
			}
		});
		input.addEventListener('input', () => input.classList.toggle('invalid', parse(c, input.value) === undefined));
		input.addEventListener('blur', () => finish(true, undefined));
	}

	/** Toggles the Boolean cells among the given ones. */
	function toggleBools(/** @type {Cell[]} */ cells) {
		for (const cell of cells) {
			const c = data.columns[cell.col];
			if (!isBool(c)) continue;
			const r = data.rows[cell.row];
			if (r) post({ type: 'set', row: cell.row, col: cell.col, value: !r.values[cell.col] });
		}
	}

	function post(/** @type {any} */ edit) {
		vscode.postMessage({ type: 'edit', edit });
	}

	// ---- events ---------------------------------------------------------------

	scroll.addEventListener('scroll', () => requestAnimationFrame(() => render(false)));
	window.addEventListener('resize', () => render(false));
	$('filter').addEventListener('input', apply);
	$('onlyOverridden').addEventListener('change', apply);
	$('showSource').addEventListener('change', () => { header(); render(false); });
	thead.addEventListener('click', (e) => {
		const th = /** @type {HTMLElement} */ (e.target).closest('tr.names th');
		if (!th) return;
		const col = Number(/** @type {HTMLElement} */ (th).dataset.col);
		if (col < 0) return;
		sortDir = sortCol === col ? -sortDir : 1;
		sortCol = col;
		header();
		apply();
	});
	thead.addEventListener('input', (e) => {
		const t = /** @type {HTMLInputElement} */ (e.target);
		const col = t.dataset && t.dataset.col;
		if (col === undefined) return;
		colFilters[Number(col)] = t.value.toLowerCase();
		apply();
	});
	tbody.addEventListener('click', (e) => {
		const target = /** @type {HTMLElement} */ (e.target);
		const td = target.closest('td[data-col]');
		const r = rowAt(target);
		if (!td || !r) return;
		const col = Number(/** @type {HTMLElement} */ (td).dataset.col);
		const c = data.columns[col];
		// Ctrl+click (or a click in the viewer) on a reference opens the row it points to.
		if (c.refTable && r.values[col] && (data.mode === 'view' || e.ctrlKey || e.metaKey)) {
			vscode.postMessage({ type: 'open', table: c.refTable, key: text(r.values[col]) });
			return;
		}
		const cell = { row: r.index, col };
		if (e.shiftKey && anchor.row >= 0) {
			// Extend the range from the active cell.
			extent = cell;
			extra.clear();
		} else if (e.ctrlKey || e.metaKey) {
			// Add the row to the selection, or take it out.
			const was = new Set(selected);
			collapse(cell);
			for (const i of was) extra.add(i);
			if (was.has(r.index)) {
				extra.delete(r.index);
				anchor = { row: -1, col: -1 };
			}
		} else {
			collapse(cell);
		}
		syncSelected();
		// Only restyle: rebuilding the rows here would replace the cell between
		// the two clicks of a double-click, and the dblclick would go to a cell
		// no longer in the table.
		refreshSelection();
		scroll.focus();
	});
	tbody.addEventListener('dblclick', (e) => {
		const target = /** @type {HTMLElement} */ (e.target);
		const td = target.closest('td[data-col]');
		const r = rowAt(target);
		if (td && r) startEdit(r.index, Number(/** @type {HTMLElement} */ (td).dataset.col), undefined);
	});

	/** Empties the editable cells of the range (one undo step). */
	function clearRange() {
		const cells = rangeCells().flat().filter((cell) => editable(data.columns[cell.col]));
		if (cells.length) vscode.postMessage({ type: 'setMany', clear: true, cells });
	}

	function deleteRows() {
		if (selected.size) vscode.postMessage({ type: 'delete', indices: [...selected] });
	}

	scroll.addEventListener('keydown', (e) => {
		// Keys typed in the column filters (inside the scroll area) are theirs.
		if (editing || e.target !== scroll || !data) return;
		const mod = e.ctrlKey || e.metaKey;
		const shift = e.shiftKey;
		const page = Math.max(1, Math.floor((scroll.clientHeight - thead.offsetHeight) / ROW) - 1);
		const fp = rowPos.get(focus.row);
		const edit = editMode();
		/** @type {(() => void) | undefined} */
		let action;
		switch (e.key) {
			case 'ArrowUp': action = () => (mod ? moveTo(0, colPos[(shift ? extent : focus).col] ?? 0, shift) : moveBy(-1, 0, shift)); break;
			case 'ArrowDown': action = () => (mod ? moveTo(view.length - 1, colPos[(shift ? extent : focus).col] ?? 0, shift) : moveBy(1, 0, shift)); break;
			case 'ArrowLeft': action = () => (mod ? moveTo(rowPos.get((shift ? extent : focus).row) ?? 0, 0, shift) : moveBy(0, -1, shift)); break;
			case 'ArrowRight': action = () => (mod ? moveTo(rowPos.get((shift ? extent : focus).row) ?? 0, order.length - 1, shift) : moveBy(0, 1, shift)); break;
			case 'Home': action = () => moveTo(mod ? 0 : rowPos.get((shift ? extent : focus).row) ?? 0, 0, shift); break;
			case 'End': action = () => moveTo(mod ? view.length - 1 : rowPos.get((shift ? extent : focus).row) ?? 0, order.length - 1, shift); break;
			case 'PageUp': action = () => moveBy(-page, 0, shift); break;
			case 'PageDown': action = () => moveBy(page, 0, shift); break;
			case 'Tab': action = () => tabMove(shift ? -1 : 1); break;
			case 'Escape':
				if (fp !== undefined) action = () => { collapse(focus); syncSelected(); refreshSelection(); };
				break;
			case 'Enter':
			case 'F2':
				if (edit && fp !== undefined && !mod) action = () => startEdit(focus.row, focus.col, undefined);
				break;
			case 'Delete':
			case 'Backspace':
				if (edit && !mod) action = clearRange;
				break;
			case '-':
				if (edit && mod) action = deleteRows;
				break;
			case 'a':
			case 'A':
				if (mod && !shift && view.length && order.length) {
					action = () => {
						anchor = cellAt(0, 0);
						extent = cellAt(view.length - 1, order.length - 1);
						extra.clear();
						if (fp === undefined) focus = { ...anchor };
						syncSelected();
						refreshSelection();
					};
				}
				break;
		}
		if (!action && e.key === ' ' && shift && !mod && fp !== undefined) {
			// The whole row; the active cell stays.
			action = () => {
				anchor = cellAt(fp, 0);
				extent = cellAt(fp, order.length - 1);
				extra.clear();
				syncSelected();
				refreshSelection();
			};
		} else if (!action && e.key === ' ' && !mod && edit && fp !== undefined && isBool(data.columns[focus.col])) {
			action = () => toggleBools([focus]);
		} else if (!action && edit && fp !== undefined && e.key.length === 1 && (!mod || (e.ctrlKey && e.altKey)) && !e.metaKey) {
			// Typing replaces the value (AltGr shows as Ctrl+Alt).
			const key = e.key;
			action = () => startEdit(focus.row, focus.col, key);
		}
		if (!action) return; // VS Code gets the rest (undo, redo, save, the clipboard...)
		e.preventDefault();
		e.stopPropagation();
		action();
	});

	// ---- clipboard ------------------------------------------------------------

	/** A value as copied: full precision, one line. */
	function copyText(/** @type {any} */ v) {
		return v === null || v === undefined ? '' : String(v).replace(/[\t\r\n]+/g, ' ');
	}

	document.addEventListener('copy', (e) => {
		// Clipboard events go to the body when no text is selected: check where the focus is.
		if (document.activeElement !== scroll || editing || !data || !e.clipboardData) return;
		const rows = rangeCells();
		if (!rows.length) return;
		e.preventDefault();
		e.clipboardData.setData('text/plain', rows.map((line) => line.map((cell) => copyText(data.rows[cell.row].values[cell.col])).join('\t')).join('\n'));
	});

	document.addEventListener('paste', (e) => {
		if (document.activeElement !== scroll || editing || !editMode() || !e.clipboardData) return;
		e.preventDefault();
		const lines = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').split('\n');
		if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
		const grid = lines.map((l) => l.split('\t'));
		const b = bounds();
		const start = b ? { p: b.r0, c: b.c0 } : { p: rowPos.get(focus.row), c: colPos[focus.col] };
		if (start.p === undefined || start.c === undefined) return;
		/** @type {{ row: number, col: number, value: string }[]} */
		const cells = [];
		if (grid.length === 1 && grid[0].length === 1 && b) {
			// One value over a range fills it.
			for (const cell of rangeCells().flat()) cells.push({ ...cell, value: grid[0][0] });
		} else {
			grid.forEach((line, i) => line.forEach((value, j) => {
				const p = start.p + i, c = start.c + j;
				if (p < view.length && c < order.length) cells.push({ row: view[p].index, col: order[c], value });
			}));
			// Select what was pasted.
			const last = cellAt(start.p + grid.length - 1, start.c + Math.max(...grid.map((l) => l.length)) - 1);
			anchor = cellAt(start.p, start.c);
			focus = { ...anchor };
			extent = last;
			extra.clear();
			syncSelected();
			refreshSelection();
		}
		if (cells.length) vscode.postMessage({ type: 'setMany', cells });
	});

	$('add').addEventListener('click', () => vscode.postMessage({ type: 'add', after: selected.size ? Math.max(...selected) : -1 }));
	$('duplicate').addEventListener('click', () => vscode.postMessage({ type: 'duplicate', indices: [...selected] }));
	$('delete').addEventListener('click', deleteRows);
	$('import').addEventListener('click', () => vscode.postMessage({ type: 'import' }));
	$('updateSchema').addEventListener('click', () => vscode.postMessage({ type: 'updateSchema' }));

	/** Rows as the grid keeps them: model index plus the row data. */
	function withIndex(/** @type {any[]} */ rows) {
		return rows.map((r, index) => (Array.isArray(r) ? { index, values: r } : { index, ...r }));
	}

	window.addEventListener('message', (e) => {
		const msg = e.data;
		switch (msg.type) {
			case 'error':
				$('info').textContent = '';
				$('errors').textContent = msg.message;
				$('updateSchema').classList.toggle('hidden', !msg.schema);
				return;
			case 'notice': {
				// A passing note (cells a paste skipped): shown for a while, then the file's own errors again.
				const el = $('errors');
				el.textContent = msg.message;
				clearTimeout(noticeTimer);
				noticeTimer = setTimeout(() => { if (el.textContent === msg.message) el.textContent = (data.errors || []).join('\n'); }, 8000);
				return;
			}
			case 'init': {
				data = { ...msg, rows: withIndex(msg.rows) };
				const edit = data.mode === 'edit';
				for (const el of document.querySelectorAll('.view-only')) el.classList.toggle('hidden', edit);
				for (const el of document.querySelectorAll('.edit-only')) el.classList.toggle('hidden', !edit || data.readOnly);
				$('errors').textContent = (data.errors || []).join('\n');
				$('banner').textContent = data.banner || '';
				$('banner').classList.toggle('hidden', !data.banner);
				$('updateSchema').classList.toggle('hidden', !data.schemaProblem);
				colFilters = [];
				collapse({ row: -1, col: -1 });
				selected.clear();
				header();
				if (edit) {
					// Reference keys are needed to mark unknown values.
					for (const c of data.columns) if (c.refTable) needOptions(c);
				}
				break;
			}
			case 'rows': {
				data.rows = withIndex(msg.rows);
				data.effects = msg.effects;
				// Rows were added or removed: keep the cells on rows that exist.
				const n = data.rows.length;
				for (const cell of [focus, anchor, extent]) if (cell.row >= n) cell.row = n - 1;
				for (const i of [...extra]) if (i >= n) extra.delete(i);
				if (msg.select && msg.select.length) {
					// New rows (added, duplicated, imported): select them, from their first cell.
					const col = focus.col >= 0 ? focus.col : order[0];
					collapse({ row: msg.select[0], col });
					extent = { row: msg.select[msg.select.length - 1], col };
					revealFocus = true;
				}
				break;
			}
			case 'effects':
				data.effects = msg.effects;
				render(false);
				return;
			case 'refKeys': {
				refOptions.set(optionsKey({ refTable: msg.table, lookup: msg.lookup }), msg.error ? { error: msg.error } : { options: msg.options });
				if (msg.options) refKeys.set(msg.table, new Set(msg.options.map((/** @type {any} */ o) => o.key)));
				if (onOptions) onOptions();
				render(false);
				return;
			}
		}
		if (msg.filter !== undefined) /** @type {HTMLInputElement} */ ($('filter')).value = msg.filter;
		if (data) apply();
		if (revealFocus) {
			revealFocus = false;
			reveal(focus);
			refreshSelection();
		}
	});
	vscode.postMessage({ type: 'ready' });
})();
