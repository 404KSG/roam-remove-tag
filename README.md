# Roam Remove Tag

Remove page tags from one or many Roam Research blocks without leaving the editor.

## Features

- Adds **Remove Current Page Tag** and **Remove All Tags & Aliases** to both the single-block and multi-select context menus.
- Handles `#tag`, `#[[Page Title]]`, Unicode tags such as `#café`, and `[*](((uid)))` star aliases.
- Preserves URL fragments, inline code, fenced code, unrelated tags, children, and existing whitespace.
- Supports current and legacy Roam context-menu UID shapes.
- Reports how many selected blocks were updated or failed.
- Cleans up registered commands when unloaded or re-run.

Only explicitly selected blocks are edited. Selecting a parent does not recursively modify unselected descendants.

## Install

### Roam Depot

Install **Roam Remove Tag** from Roam Depot, then right-click a block bullet or a multi-selection.

### `roam/js`

1. Create a `{{[[roam/js]]}}` block.
2. Paste the contents of [`roamjs.js`](./roamjs.js) into a child JavaScript code block.
3. Run the script. Re-running it safely replaces the previous instance.

## Development

```sh
npm install
npm test
npm run build
npm run check
```

`extension.js` is the Roam Depot entry point. `roamjs.js` is generated from the same tested source, so the two installations stay behaviorally aligned.

## License

MIT
