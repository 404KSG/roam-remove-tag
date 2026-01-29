# Roam Remove Tag

Remove page tags from one or many blocks without leaving the Roam editor.

## Features

- Right-click the bullet of a single block to reveal two actions:
  - **Remove Tags Matching Page** – strips tags that reference the current page (for example `#[[Daily Notes]]` on the "Daily Notes" page).
  - **Remove All Block Tags** – removes every hash tag in the block, including `#tag` and `#[[Multi Word Tag]]`.
- Multi-select a group of blocks, right-click the selection, and run the same actions across every selected block.
- Cleans up leftover whitespace so sentences stay readable after tag removal.

## Usage

1. Install the extension through Roam Depot.
2. In any page, right-click a block (or a multi-selection) and pick one of the **Remove** commands.
3. The extension edits the block text in-place, leaving all other formatting and children untouched.

### Running with `roam/js`

1. Copy the contents of `roam-remove-tag/roamjs.js`.
2. Paste the script into a `roam/js` block in your graph.
3. Click the blue **Run** button. The context menu commands will appear once Roam finishes loading its API (no refresh needed).



## How It Works

- Registers custom commands with Roam's native block context menu API, so the interaction stays consistent with built-in options.
- Uses the Roam Alpha API to pull block content, remove the requested tag patterns, and write the cleaned text back to the same blocks.
- Handles both hashtag (`#tag`) and bracketed tag (`#[[Tag Name]]`) formats, and only removes matches when they exist.

## Limitations

- Inline code containing hashes (for example `` `#include` ``) is left untouched only if it is not detected as a tag; avoid mixing hash-prefixed code and page tags in the same block for best results.
- The current page match relies on the block's page title. Removing tags that alias the page title (for example `#[[Page Title]]`) is supported, but custom aliases are not automatically detected.
