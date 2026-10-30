# Debug the mod in the game

1. Open `pack/script/campaign/mod/<mod>.lua` and click left of a line number
   in `on_heartbeat` to set a breakpoint.
2. In Run and Debug (Ctrl+Shift+D), pick **Launch into a save** and press F5.
3. Pick a campaign save. The game starts, loads it, and stops at the breakpoint.

While the game runs you can evaluate Lua in the Debug Console, browse the
**Campaign** view, and run a file or selection in the game from the editor's
context menu.

Breakpoints slow scripts down while any are set; remove the ones you no
longer need.
