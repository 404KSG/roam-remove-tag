# Roam Remove Tag

Remove page tags from one or many Roam Research blocks without leaving the editor.

## Demo

[![Watch the Roam Remove Tag demo](./assets/roam-remove-tag-demo.jpg)](./assets/roam-remove-tag-demo.mp4)

[Watch the full 60-second demo](./assets/roam-remove-tag-demo.mp4).

## Features

- Adds **Remove Block's Page Tag** and **Remove All Tags & Aliases** to both the single-block and multi-select context menus.
- Handles `#tag`, `#[[Page Title]]`, Unicode tags such as `#café`, and `[*](((uid)))` star aliases.
- Preserves URL fragments, arbitrary backtick code spans, fenced code, unrelated tags, children, and existing whitespace.
- Supports current and legacy Roam context-menu UID shapes.
- Uses Roam's native Blueprint notifications and reports updated or failed blocks.
- Safely rolls back partial menu registration and prevents duplicate Depot/`roam/js` instances.

Only explicitly selected blocks are edited. Selecting a parent does not recursively modify unselected descendants.

## Install

### Roam Depot

Install **Roam Remove Tag** from Roam Depot, then right-click a block bullet or a multi-selection.

### `roam/js`

1. Create a `{{[[roam/js]]}}` block.
2. Paste the contents of [`roamjs.js`](./roamjs.js) into a child JavaScript code block.
3. Run the script. Re-running it safely replaces the previous instance.

Use one installation method at a time. If both are present, the Depot extension takes priority and the `roam/js` copy stays inactive.

## Development

```sh
npm install
npm test
npm run build
npm run check
```

`extension.js` is the Roam Depot entry point. `roamjs.js` is generated from the same tested source, and CI verifies both bundles are current.

See [CHANGELOG.md](./CHANGELOG.md) for release notes.

## License

MIT
