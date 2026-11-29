# Create a mod project

New to the extension? The
[quick guide](https://github.com/ECHekman/Total-War-SDK/blob/main/docs/quick-guide/README.md)
goes from here to a paused game in five minutes, with screenshots.

- **TotalWar: Create Mod Project…** starts a new mod from a small example
  campaign script.
- **TotalWar: Create Project from Pack…** starts from a mod you have as a
  `.pack`, with the pack's files instead of the example script.

Both ask for a mod name and a folder, find WARHAMMER III
through Steam, and write:

- `pack/`: the mod's files, at the paths they get in the `.pack`. The example
  script is `pack/script/campaign/mod/<mod>.lua`;
- `.vscode/launch.json`: **Launch into a save**, **Launch to the main menu**
  and **Attach to the running game**;
- `.vscode/tasks.json`: the `totalwar-pack` task that packs `pack/` and
  installs the mod before every launch;
- `<mod>.code-workspace`: the workspace to open.

## Open the workspace

Click **Open** when it asks. This opens `<mod>.code-workspace`, which shows
two folders in the Explorer: your project, and **Virtual TW Source Files**
with the game's own files (read-only).

Later, open the project with **File → Open Workspace from File…** (or
**File → Open Recent**), not **Open Folder**, or the game's files are missing
from the Explorer.
