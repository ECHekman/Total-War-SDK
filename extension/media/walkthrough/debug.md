# Debug the mod in the game

The example script calls `on_heartbeat` every 10 seconds while the campaign
map is open, so it is the easiest place to stop in.

1. Open `pack/script/campaign/mod/<mod>.lua` and click left of the line
   number on `heartbeats = heartbeats + 1` to set a breakpoint.
2. In Run and Debug (Ctrl+Shift+D), pick **Launch into a save** and press F5.
3. Pick a campaign save. Your mod is packed and installed, the game starts
   with only your mod and the debugger, and loads the save.
4. About 10 seconds after the campaign map shows, the game stops at the
   breakpoint. **Variables** and **Call Stack** show where it is; F10 and F11
   step, F5 continues.

While the game runs you can evaluate Lua in the Debug Console
(`cm:model():turn_number()`), browse the **Campaign** view, and run a file or
selection in the game from the editor's context menu. Shift+F5 stops
debugging and closes the game.

Breakpoints slow scripts down while any are set; remove the ones you no
longer need.
