# Changelog

## Unreleased

- The Marketplace page and the **Create a mod project** step of the walkthrough
  link to the [quick guide](https://github.com/ECHekman/Total-War-SDK/blob/main/docs/quick-guide/README.md),
  which shows the first steps with screenshots.

## 0.1.1

- The **Campaign** view, **Run File / Run Selection in the Game**, hot reload
  and the event monitor failed in the game with "attempt to perform arithmetic
  on field 'huge'" whenever a result held a number: the game's Lua has no
  `math.huge`.
- The DB and loc editors work from the keyboard, with Excel's keys:
  - arrows, Ctrl+arrows, Home/End, Page Up/Down and Tab move between cells, and
    Shift extends a range;
  - typing replaces a value, and Enter or F2 edits it; while editing, Enter
    saves and moves down, and Tab saves and moves right;
  - Ctrl+C and Ctrl+V copy and paste ranges as tab-separated text (to and from
    Excel), and one value pasted over a range fills it.
- In the DB and loc editors, **Delete** now empties the selected cells. Ctrl+-
  (or the **Delete** button) deletes rows.
- Tabbing through a Boolean cell no longer flips it.

## 0.1.0

- **Get Started with Total War Modding** walkthrough (Help → Welcome): create a
  project, debug it in the game, browse the database, set up Lua IntelliSense
  and check the mod.
- **TotalWar: Report a Problem…** opens the bug form on GitHub with the
  extension, VS Code, game and schema versions filled in.
- Error messages have a **Show Log** button, and the `Total War Modding Tools`
  output is a log with levels and timestamps (errors include their stack).
- The extension no longer starts in every window: it starts in folders with a
  `pack` folder, when a Lua file opens, and for its commands, editors, debug
  sessions and the `totalwar:/` file system. The Game Database view loads the
  game's packs when it is first shown instead of at startup.

## 0.0.1

The first release of **Total War Modding Tools**, the successor to the TW Lua
Debugger extension, published as a new extension (`Fietspompje.total-war-modding-tools`).
The debug adapter was rewritten: the C# `DebugAdapter.exe` is gone, and the
adapter now runs inside VS Code (TypeScript, `@vscode/debugadapter`).

### Changes from TW Lua Debugger 1.x
- All ids are new so both extensions can be installed side by side: debug
  type `totalwar-lua` (was `lua`), task type `totalwar-pack` (was `pack`), the
  `totalwar:/` file system (was `twsource:/`) and `totalwar.*` commands and
  settings (were `twdev.*`). Update `"type"` in existing launch and task
  configurations. The `encoding` option was removed (messages are always UTF-8).
- The debugger mod is no longer distributed on the Steam Workshop. Every debug
  session packs it from the extension into the game's `data` folder and lists
  it in the mod list (`installDebuggerMod` launch option), so it always matches
  the extension. Disable or unsubscribe from the old Workshop mod; the Debug
  Console reports it when it is still active.

### New
- **TotalWar: Create Mod Project…** creates a ready-to-debug example mod
  (script, launch configurations, pack task, workspace with the virtual
  sources) for your game install.
- `totalwar-pack` task option `dependencies`: Workshop item ids, packs or local mod
  folders the mod needs; the task resolves and packs them and writes the
  project's mod list (your mod first, so it wins over its dependencies).
- The virtual sources merge mods in mod list order (first wins), as the game
  does, instead of RPFM's alphabetical order.
- Launch configurations can ask for a campaign save with the
  `totalwar.pickSaveGame` command input (newest first).
- Conditional breakpoints, hit counts and logpoints.
- Break on `script_error()` from mod scripts (on by default), on every
  `script_error()` including the game's own (off by default), and on `error()` calls.
- Pause stops at the next line of script code instead of inside the poller.
- Change variables from the Variables view; evaluate statements and
  assignments in the Debug Console, also while the game is running.
- Hover evaluation, table previews, coroutines shown as threads.
- The game's script log (`out`, `print`) is mirrored to the Debug Console
  (`captureOutput`).
- Stack frames in pack files open from the virtual `totalwar:/` file system;
  local copies (`sourceFilesPath`, workspace folders) are preferred.
- Attaching works at any time: the game picks up a debug session within a
  second, also after VS Code was restarted.
- Breakpoints survive frontend -> campaign -> battle switches.
- The virtual source folder is split by origin: `@basegame/` for the game's
  own files, `@mods/<pack>/` for each mod's. Stack frames open the copy the
  game runs.
- The virtual source folder includes all of the game's own packs (from its
  manifest) plus the mods in the mod list, and reloads when the mod list
  changes.
- A "waiting for the game" notification replaces the WinForms window.
- `F5` without a `launch.json` finds the game through Steam.

- The debugger mod changes nothing in the game until VS Code connects, and
  restores the functions it wrapped when it disconnects.
- `"trace": true` also makes the game write `tw_lua_debugger/debuggee.log`.
- Debug Console completions (also `obj:` methods of the game's interfaces),
  exception details with a Lua traceback, large tables shown in pages, and a
  Loaded Scripts view.
- If VS Code goes away, the game resumes (when paused) or detaches by itself
  within a few seconds instead of waiting forever; stale sessions are ignored.
- The communication files are started over when they grow past 1 MB.
- A different debugger mod version in the game is reported in the Debug Console.

- Modding SDK:
  - Workshop dependencies of the `totalwar-pack` task, and the items they require, are
    subscribed to and downloaded through Steam when missing
    (`totalwar.autoSubscribeDependencies`).
  - Lua IntelliSense for the game's script library (LuaLS stubs generated from
    CA's doc comments), event name completion for `add_listener`, DB key
    completion and Ctrl+click in Lua strings.
  - DB tables and loc files as RPFM TSV (packed as binary), a loc file editor,
    loc texts in the DB key hover.
  - Mod checks in the Problems view (outdated table versions, broken
    references, repeated keys, missing loc), table migration to the game's
    version, and a report of conflicts between the mods in the mod list.
  - Copy a game entity (unit, building, ...) with its rows and texts into the mod.
  - Campaign view, event monitor, running code in the game (and hot reload) and
    a sampling profiler while the game is connected.
  - **TotalWar: Create Project from Pack…** and **TotalWar: Import Pack into
    Project…** unpack a pack into a new or the open project.
  - **TotalWar: Copy to Mod** copies a file from the virtual files into the
    mod's `pack` folder at the same path.
  - Text files in the packs open in their language (XML for variant mesh
    definitions, wsmodels, materials and the other formats RPFM reads as
    text), decoded by RPFM, so UTF-16 files read correctly.
  - Asset paths in XML files are links with hovers, texture thumbnails and
    folder-by-folder completion; paths in the mod that point at no file are
    reported, also by **TotalWar: Check Mod DB Tables, Loc Files and Asset
    Paths**.
  - Portrait settings, battle animation fragments, anim tables, matched combat,
    BMD and vegetation files open as JSON, with JSON schemas, and save back to
    binary. A file is editable when saving it unchanged gives back its exact
    bytes (checked on opening), otherwise read only; saves are checked by
    reading them back. **Copy to Mod** works from the JSON of a game file.
  - Portrait settings: art set ids and variant file names show their DB row on
    hover, complete from the tables, and are reported when missing.

### Fixed from TW Lua Debugger 1.x
- Stopping a game that Steam had restarted could stop other running copies of
  the game; now only copies started by the debug session are stopped.
- Launching from a folder with spaces (e.g. `Program Files (x86)`) ignored the
  mod list, so the debugger mod never loaded.
- Requests with backslashes (e.g. evaluated strings) were corrupted.
- The `totalwar-pack` task kept running after an error and ignored the normalised mod
  name when installing.
- The virtual file system reported every path as existing.
