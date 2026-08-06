import assert from "node:assert/strict";
import test from "node:test";

import { createRoamRemoveTagPlugin } from "../src/plugin.js";

const createRoamHarness = ({ blocks }) => {
  const blockCommands = [];
  const multiSelectCommands = [];
  const updates = [];
  const removedCommands = [];

  const createMenu = (commands, prefix) => ({
    addCommand: (command) => {
      commands.push(command);
      return `${prefix}-${commands.length}`;
    },
    removeCommand: (commandId) => removedCommands.push(commandId),
  });

  return {
    api: {
      pull: (_query, [_attribute, uid]) => blocks[uid] || null,
      updateBlock: async ({ block }) => updates.push(block),
      ui: {
        blockContextMenu: createMenu(blockCommands, "block"),
        msContextMenu: createMenu(multiSelectCommands, "multi"),
      },
    },
    blockCommands,
    multiSelectCommands,
    removedCommands,
    updates,
  };
};

test("single-block page command removes only its source page tag", async () => {
  const harness = createRoamHarness({
    blocks: {
      abc123XYZ: {
        "block/string": "Keep #Other; remove #[[Develop]].",
        "block/page": { "node/title": "Develop" },
      },
    },
  });
  const plugin = createRoamRemoveTagPlugin({ api: harness.api });

  await plugin.onload();
  const command = harness.blockCommands.find(
    ({ label }) => label === "Remove Block's Page Tag"
  );
  await command.callback({ "block-uid": "abc123XYZ" });

  assert.deepEqual(harness.updates, [
    { uid: "abc123XYZ", string: "Keep #Other; remove." },
  ]);
});

test("both commands work from multi-select across supported UID shapes", async () => {
  const harness = createRoamHarness({
    blocks: {
      parent001: {
        "block/string": "Parent #标签",
        "block/page": { "node/title": "Develop" },
        "block/children": [{ "block/uid": "child0001" }],
      },
      child0001: {
        "block/string": "Child #[[Develop]] [*](((ref123456)))",
        "block/page": { "node/title": "Develop" },
      },
    },
  });
  const plugin = createRoamRemoveTagPlugin({ api: harness.api });

  await plugin.onload();
  assert.deepEqual(
    harness.blockCommands.map(({ label }) => label),
    ["Remove Block's Page Tag", "Remove All Tags & Aliases"]
  );
  assert.deepEqual(
    harness.multiSelectCommands.map(({ label }) => label),
    ["Remove Block's Page Tag", "Remove All Tags & Aliases"]
  );

  const command = harness.multiSelectCommands.find(
    ({ label }) => label === "Remove All Tags & Aliases"
  );
  await command.callback({
    blocks: [{ "block-uid": "parent001" }, { uid: "child0001" }],
  });

  assert.deepEqual(harness.updates, [
    { uid: "parent001", string: "Parent" },
    { uid: "child0001", string: "Child" },
  ]);
});

test("unload removes every registered command", async () => {
  const harness = createRoamHarness({ blocks: {} });
  const plugin = createRoamRemoveTagPlugin({ api: harness.api });

  await plugin.onload();
  await plugin.onunload();

  assert.deepEqual(harness.removedCommands, [
    "block-1",
    "block-2",
    "multi-1",
    "multi-2",
  ]);
});

test("load rolls back commands when registration fails partway", async () => {
  const removedCommands = [];
  let registrations = 0;
  const api = {
    pull: () => null,
    updateBlock: async () => {},
    ui: {
      blockContextMenu: {
        addCommand: () => {
          registrations += 1;
          if (registrations === 2) throw new Error("registration failed");
          return "block-1";
        },
        removeCommand: (commandId) => removedCommands.push(commandId),
      },
      msContextMenu: {
        addCommand: () => "multi-unused",
        removeCommand: (commandId) => removedCommands.push(commandId),
      },
    },
  };
  const plugin = createRoamRemoveTagPlugin({ api });

  await assert.rejects(plugin.onload(), /registration failed/);

  assert.deepEqual(removedCommands, ["block-1"]);
});

test("block reads accept legacy colon-prefixed pull keys", async () => {
  const harness = createRoamHarness({
    blocks: {
      legacy001: {
        ":block/string": "Legacy #[[Develop]]",
        ":block/page": { ":node/title": "Develop" },
      },
    },
  });
  const plugin = createRoamRemoveTagPlugin({ api: harness.api });

  await plugin.onload();
  const command = harness.blockCommands.find(
    ({ label }) => label === "Remove Block's Page Tag"
  );
  await command.callback({ blockUid: "legacy001" });

  assert.deepEqual(harness.updates, [{ uid: "legacy001", string: "Legacy" }]);
});

test("multi-select accepts nested selection UID arrays", async () => {
  const harness = createRoamHarness({
    blocks: {
      selected1: {
        "block/string": "Selected #tag",
        "block/page": { "node/title": "Page" },
      },
    },
  });
  const plugin = createRoamRemoveTagPlugin({ api: harness.api });

  await plugin.onload();
  const command = harness.multiSelectCommands.find(
    ({ label }) => label === "Remove All Tags & Aliases"
  );
  await command.callback({ selection: { uids: ["selected1"] } });

  assert.deepEqual(harness.updates, [{ uid: "selected1", string: "Selected" }]);
});

test("a failed block update does not stop the remaining selection", async () => {
  const harness = createRoamHarness({
    blocks: {
      fails0001: {
        "block/string": "Fails #tag",
        "block/page": { "node/title": "Page" },
      },
      works0001: {
        "block/string": "Works #tag",
        "block/page": { "node/title": "Page" },
      },
    },
  });
  harness.api.updateBlock = async ({ block }) => {
    if (block.uid === "fails0001") throw new Error("write failed");
    harness.updates.push(block);
  };
  const notifications = [];
  const plugin = createRoamRemoveTagPlugin({
    api: harness.api,
    notify: (result) => notifications.push(result),
  });

  await plugin.onload();
  const command = harness.multiSelectCommands.find(
    ({ label }) => label === "Remove All Tags & Aliases"
  );
  const result = await command.callback({
    blocks: [{ uid: "fails0001" }, { uid: "works0001" }],
  });

  assert.deepEqual(result, { failed: 1, selected: 2, updated: 1 });
  assert.deepEqual(harness.updates, [{ uid: "works0001", string: "Works" }]);
  assert.deepEqual(notifications, [result]);
});
