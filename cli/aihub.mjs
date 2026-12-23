#!/usr/bin/env node
// The command was called aihub before the rename to MaruDeck. `npm link` from those installs points here.
import { main } from './marudeck.mjs';
await main(process.argv.slice(2));
