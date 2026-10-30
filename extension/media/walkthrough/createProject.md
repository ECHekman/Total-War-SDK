# Create a mod project

**TotalWar: Create Mod Project…** asks for a mod name and a folder, finds
WARHAMMER III through Steam, and writes:

- `pack/script/campaign/mod/<mod>.lua`: an example campaign script;
- `.vscode/launch.json`: **Launch Total War** and **Launch into a save**;
- `.vscode/tasks.json`: the `totalwar-pack` task that packs `pack/` and
  installs the mod before every launch;
- `<mod>.code-workspace`: your project next to the game's files
  (**Virtual TW Source Files**).

Open the workspace file when it asks, so the game's scripts show in the Explorer.
