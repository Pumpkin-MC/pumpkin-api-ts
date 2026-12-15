# Pumpkin API for TypeScript

This package provides the TypeScript bindings for building [Pumpkin](https://github.com/Pumpkin-MC/Pumpkin) plugins using WebAssembly (Wasm) components.

## Features

- **Type-safe API**: Full TypeScript definitions for all Pumpkin plugin interfaces.
- **Easy Build Process**: Includes a build script to bundle your TypeScript code and componentize it into a `.wasm` file.
- **Wasm Components**: Built on the WebAssembly Component Model for high performance and portability.

## Installation

```bash
npm install @pumpkinmc/pumpkin-api-ts
```

## Creating a Plugin

1. Create a new TypeScript file (e.g., `my-plugin.ts`).
2. Extend the `Plugin` class and implement the `metadata()` method.
3. Register your plugin using `registerPlugin()`.
4. Add `export * from "@pumpkinmc/pumpkin-api-ts";` at the end.

Example:

```typescript
import { Plugin, registerPlugin } from "@pumpkinmc/pumpkin-api-ts";

import { PluginMetadata } from "pumpkin:plugin/metadata@0.2.0";
import { Context } from "pumpkin:plugin/context@0.2.0";
import { TextComponent } from "pumpkin:plugin/text@0.2.0";
import * as logging from "pumpkin:plugin/logging@0.2.0";
import { Event } from "pumpkin:plugin/event@0.2.0";

class MyPlugin extends Plugin {
  metadata(): PluginMetadata {
    return {
      name: "My TypeScript Plugin",
      version: "0.1.0",
      authors: ["alex"],
      description: "A sample plugin written in TypeScript",
      dependencies: [],
      permissions: [],
    };
  }
  onLoad(ctx: Context): void {
    super.onLoad(ctx);
    logging.log("info", "Hello from TypeScript plugin!");

    this.registerEvent(ctx, "player-join", (_srv, evt: Event) => {
      const data = evt.getPlayerJoin();
      logging.log("info", `Player ${data.player.getName()} joined!`);

      data.player
        .getWorld()
        .broadcastSystemMessage(
          TextComponent.text(`Welcome ${data.player.getName()} to the server!`),
          false,
        );
    });
  }
}

registerPlugin(new MyPlugin());

export * from "@pumpkinmc/pumpkin-api-ts";
```

## Building Your Plugin

### Host compatibility

The TypeScript SDK uses Pumpkin's plugin API v0.2.0. The build tool's
`componentize-qjs` runtime also imports WASI Preview 2 (WASI 0.2). A Pumpkin
host needs to support both sets of imports to load the generated component.
Pumpkin builds that include [#4899](https://github.com/Pumpkin-MC/Pumpkin/pull/4899)
and only register WASI 0.3 reject these components before the plugin starts.

To inspect the WASI imports of a built plugin, run:

```bash
npx --package=@bytecodealliance/jco@1.42.0 jco wit build/my-plugin.wasm
```

An import such as `wasi:cli/environment@0.2.12` requires WASI Preview 2 support
from the host.

To build your plugin into a `.wasm` component, use the provided build script:

```bash
./node_modules/.bin/pumpkin-plugin-build <entry-file.ts> <output-file.wasm>
```

Example:

```bash
./node_modules/.bin/pumpkin-plugin-build my-plugin.ts build/my-plugin.wasm
```

For convience, it's recommended to add a scripts section to your `package.json`

```json
{
  "scripts": {
    "build": "pumpkin-plugin-build my-plugin.ts build/my-plugin.wasm"
  },
  "dependencies": {
    ...
  }
}
```

Execute with `npm run build`
