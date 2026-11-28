# Total War Modding Tools: quick guide

**Total War Modding Tools** is a free VS Code extension for making
**Total War: WARHAMMER III** mods. Its headline feature is a real debugger for
the game's Lua scripts: set a breakpoint in your mod, start the game from VS
Code, and when the game reaches that line it pauses. You see every variable,
step through the code, and type Lua into the running game.

It also puts every file of the game (and of the mods you use) in VS Code's
Explorer, so you can read the game's own scripts and copy any file into your
mod with one click.

This guide gets you from nothing to a paused game in about five minutes.

## What you need

- **Total War: WARHAMMER III** from Steam, and at least one campaign save.
- **[Visual Studio Code](https://code.visualstudio.com/)** (free) on Windows.
- The extension: in VS Code open **Extensions** (Ctrl+Shift+X), search for
  **Total War Modding Tools** and click **Install**, or get it from the
  [Marketplace](https://marketplace.visualstudio.com/items?itemName=Fietspompje.total-war-modding-tools).

## First steps

### 1. Create a mod project

Press **Ctrl+Shift+P** to open the Command Palette and run
**TotalWar: Create Mod Project…**. (Already have a mod as a `.pack`? Use
**TotalWar: Create Project from Pack…** instead.)

![The Command Palette with the TotalWar: Create commands](images/01-command-palette.png)

Type a name for your mod (letters, digits and underscores; it becomes the
`.pack` name too), then pick a folder to create it in. The extension finds the
game through Steam.

![The mod name prompt](images/02-mod-name.png)

### 2. Open the workspace

When it asks, click **Open**. Your project opens with a small example
campaign script, and the Explorer shows two folders:

- **my_first_mod**: your mod. `pack/` holds the files as they will be laid out
  in the `.pack`.
- **Virtual TW Source Files**: every file in the game, read-only (more on this
  [below](#virtual-source-files)).

Open `pack/script/campaign/mod/<your mod>.lua` and click left of the line
number on `heartbeats = heartbeats + 1` to set a breakpoint (the red dot).
`on_heartbeat` runs every 10 seconds on the campaign map, so you don't have to
do anything in the game to reach it.

![The project open in VS Code with a breakpoint on line 37](images/03-workspace.png)

To open the project later, use **File → Open Recent** (or **Open Workspace
from File…** and pick `<mod>.code-workspace`).

Prefer to be guided inside VS Code? **Help → Welcome** has a **Get Started
with Total War Modding** walkthrough with the same steps.

![The Get Started with Total War Modding walkthrough](images/04-walkthrough.png)

### 3. Start the game

Open **Run and Debug** (Ctrl+Shift+D), check that **Launch into a save** is
selected and press **F5**. Pick a save, newest first.

![Picking a campaign save to load](images/05-pick-save.png)

VS Code now packs your mod, installs it and the debugger mod into the game,
and starts the game straight into that save, with only your mod and the
debugger enabled. Your normal mod list and the launcher are left alone.

### 4. The game stops at your breakpoint

About 10 seconds after the campaign map shows up, the game freezes. Switch to
VS Code: the line is highlighted.

![VS Code paused at the breakpoint, with Variables and Call Stack](images/06-breakpoint-hit.png)

- **Variables** shows the script's locals, upvalues (here `heartbeats` and
  `mod_name`) and globals. Expand tables to look inside.
- **Call Stack** shows how the game got here.
- **F10** steps over a line, **F11** steps into a function, **F5** lets the
  game run on. **Shift+F5** stops debugging and closes the game.

### 5. Talk to the game

Open the **Debug Console** (Ctrl+Shift+Y) and type Lua. It runs inside the
game, paused or not. Try `cm:model():turn_number()` or `faction_stats`, and
type `cm:` to get completions for the game's script functions.

![The Debug Console running Lua in the game, with completions](images/07-debug-console.png)

Edit the script, press F5 again, and the game starts with your change.

## How the debugger works

You don't need to know this to use it, but it explains what you see.

- **A small debugger mod runs inside the game.** Every time you press F5,
  VS Code packs it as `tw_lua_debugger.pack` into the game's `data` folder and
  adds it to the mod list, so the game always runs the debugger that matches
  your extension. You never install it by hand.
- **The game and VS Code talk through files.** The game's Lua can't open
  network connections, so both sides write messages to files in a
  `tw_lua_debugger` folder next to the game. The game checks every second
  whether VS Code is listening, so you can also **attach** to a game you
  started yourself (the **Attach to the running game** configuration).
- **Breakpoints work by watching every line.** While at least one breakpoint
  is set, the debugger checks each line of script the game runs. That makes
  scripts several times slower, so remove breakpoints you no longer need,
  especially before long AI turns. With no breakpoints there is no cost.
- **It follows the game around.** The frontend, the campaign and battles each
  get a fresh Lua state. The debugger reconnects to each one and keeps your
  breakpoints. It can't respond during loading screens.
- **It shows the game's own code too.** Clicking a frame in the Call Stack
  opens the script that is running there, even when it is one of the game's
  files inside its packs:

  ![A game script opened from the call stack](images/08-callstack-game-script.png)

- **It can stop on errors.** In the **Breakpoints** view, **script_error() in
  mod scripts** pauses the game when a script error involves a mod script, so
  you see the state that caused it.
- **It can look at the live campaign.** While connected, the **Campaign** view
  in Run and Debug lists the factions, their characters and regions, straight
  from the game. Right-click a faction, character or region to add money or
  levels, teleport a character, give a region and so on.

  ![The Campaign view listing the player's characters](images/09-campaign-view.png)

- **If VS Code closes or crashes**, the game notices within a few seconds and
  carries on; a game paused at a breakpoint resumes by itself.

## Virtual source files

Total War keeps its files inside `.pack` archives. The extension shows all of
them, from the game and from the mods in your mod list, as a read-only folder
called **Virtual TW Source Files**. Nothing is unpacked to disk.

![The game's scripts in the Explorer, opened read-only](images/10-virtual-files.png)

- **`@basegame/`** holds the game's own files and **`@mods/<pack>/`** each
  mod's files, so you can always see where a file comes from.
- **Everything opens in a fitting editor.** Lua, XML and other text files open
  as text (also the ones the game stores as UTF-16), DB tables open in a
  sortable, filterable grid, and binary formats such as portrait settings open
  as JSON.
- **The debugger uses them.** A stack frame opens the copy of a file the game
  actually runs: the first mod in the mod list that has it, otherwise the
  game's own.
- **There are a lot of files** (over 700,000 for the game alone).
  **TotalWar: Filter Virtual Files…** (also in the right-click menu) hides
  kinds you don't need, such as audio, models or textures.

To change one of the game's files, open it and run **TotalWar: Copy to Mod**
(the ↓ button in the editor's title bar, the right-click menu in the Explorer,
or the Command Palette):

![The Copy to Mod command on a game script](images/11-copy-to-mod.png)

The file is copied into your mod's `pack` folder at the same path, which is
what the game needs to use your version instead of its own. It opens ready to
edit, and the next F5 packs it into your mod. DB keys in it are links: Ctrl+click
one to open its row in the game's tables.

![The copied script in the mod's pack folder, editable](images/12-copied-to-mod.png)

## Game Database

The game's data (units, buildings, effects, armour and so on) lives in about
1,600 DB tables spread over the game's packs and your mods. The **Game
Database** view in **Run and Debug** lists them all. Click one to open it as a
grid with the values the game actually uses for your mod list.

![The Game Database view and land_units_tables filtered to Empire infantry](images/13-game-database.png)

- **Type in the box at the top** to filter on any column, or in the `filter`
  row under a header to filter that column. Click a header to sort.
- **Blue underlined cells are references** to a row in another table (here
  each unit's armour and category). Click one to open that row.
- **Source pack** shows which pack each row comes from, and **Only rows that
  override others** shows just the rows a mod changes.
- **You can look rows up without opening the grid**: hover a key such as
  `"wh_main_emp_inf_swordsmen"` in a Lua script, or type
  `:db land_units_tables swordsmen` in the Debug Console. Neither needs the
  game running.

## DB and loc editors

Your mod's own tables live in `pack/db/<table>/` and open in the same grid,
but editable. Edit like in Excel: double-click a cell or just start typing,
use the arrow keys and Tab to move around, and copy and paste ranges.
**Add row**, **Duplicate** and **Delete** are at the top, and **Import from
game…** copies rows from the game's table so you can change them. Ctrl+S
saves, and the next F5 packs the table into your mod.

![A mod table in the DB editor, with overridden values and an unknown key](images/14-db-editor.png)

- **The effect column tells you what each row does in the game.** A row is
  either new, or it overrides a row of the game (the cells you changed are
  green). It also tells you when a row loses to another file or repeats a key.
- **Reference cells suggest the game's keys** while you type. A key that
  doesn't exist gets a dashed outline and an entry in the **Problems** view,
  like `bones` here, which should have been `bone`.
- **TotalWar: New DB Table…** (also on a folder's right-click menu) creates an
  empty table in your mod.

Loc files (`text/db/*.loc`) hold the texts the game shows, such as unit
names. They open in the same grid, with a key, the text and a tooltip flag.
**TotalWar: New Loc File…** creates one.

![A mod's loc file in the editor](images/15-loc-editor.png)

Tables and loc files can be binary files, as the game uses them, or RPFM's TSV
text format (`.tsv`, `.loc.tsv` as in these screenshots), which works better
with git. Both open in the same editor, and both are packed as binary files.

The **Problems** view also checks the whole mod against the game: table
versions older than the game's (which crash the game, and **TotalWar: Migrate
DB Table to the Game's Version** fixes them), unknown keys, repeated keys, and
new rows without a text.

## There's more

- **Copy Game Entity into the Mod…** copies a unit, building or effect bundle
  under a new key, with the rows and texts that belong to it.
- **Lua IntelliSense** for about 2,700 of the game's script functions, and DB
  keys complete inside Lua strings.
- **Show Conflicts Between Mods in the Mod List** shows which files and rows
  more than one mod changes, and which one wins.

The [full documentation](../../extension/README.md) covers all of it.

## Feedback

This is a young tool and an unofficial community project, not affiliated with
Creative Assembly or SEGA. If something doesn't work, run **TotalWar: Report a
Problem…**: it opens a GitHub issue with your versions filled in. Ideas and
questions are welcome on [GitHub](https://github.com/ECHekman/Total-War-SDK/issues).
