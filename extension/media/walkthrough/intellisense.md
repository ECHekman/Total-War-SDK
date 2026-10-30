# Set up Lua IntelliSense

The extension generates documentation for about 2,700 of the game's script
functions (`cm`, `core`, `bm`, ...) from CA's doc comments, and hands them to
the Lua extension (`sumneko.lua`, installed on request).

It sets these workspace settings:

- `Lua.runtime.version`: `Lua 5.1`
- `Lua.workspace.library`: the generated definitions

`core:add_listener` then completes the game's event names, and DB keys
complete in any string.
