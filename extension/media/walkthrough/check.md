# Check the mod

In a mod project the Problems view lists:

- tables older than the game's version, which crash the game
  (**Migrate DB Table to the Game's Version** fixes them);
- references to keys that don't exist;
- repeated keys;
- new rows without loc text;
- asset paths that point at no file.

The checks run when the project opens and when you save; **Check Mod** runs
them now. `totalwar.modDiagnostics` turns them off.
