import assert from "node:assert/strict";
import test from "node:test";

import { startRoamRemoveTagRuntime } from "../src/runtime.js";

const createRuntimeHarness = () => {
  const activeCommands = new Set();
  let nextCommandId = 0;
  const createMenu = (name) => ({
    addCommand: () => {
      const id = `${name}-${(nextCommandId += 1)}`;
      activeCommands.add(id);
      return id;
    },
    removeCommand: (id) => activeCommands.delete(id),
  });
  const globalRef = {
    roamAlphaAPI: {
      pull: () => null,
      updateBlock: async () => {},
      ui: {
        blockContextMenu: createMenu("block"),
        msContextMenu: createMenu("multi"),
      },
    },
  };

  return { activeCommands, globalRef };
};

test("Depot owns one runtime when Depot and roam/js are both installed", async () => {
  const harness = createRuntimeHarness();

  const roamJs = await startRoamRemoveTagRuntime({
    globalRef: harness.globalRef,
    source: "roamjs",
  });
  assert.equal(harness.activeCommands.size, 4);

  const depot = await startRoamRemoveTagRuntime({
    globalRef: harness.globalRef,
    source: "depot",
  });
  assert.equal(harness.activeCommands.size, 4);

  const duplicateRoamJs = await startRoamRemoveTagRuntime({
    globalRef: harness.globalRef,
    source: "roamjs",
  });
  assert.equal(duplicateRoamJs.status, "skipped");
  assert.equal(harness.activeCommands.size, 4);

  await roamJs.stop();
  assert.equal(harness.activeCommands.size, 4);

  await depot.stop();
  assert.equal(harness.activeCommands.size, 0);
});

test("concurrent starts still leave exactly one Depot runtime", async () => {
  const harness = createRuntimeHarness();

  const [roamJs, depot] = await Promise.all([
    startRoamRemoveTagRuntime({
      globalRef: harness.globalRef,
      source: "roamjs",
    }),
    startRoamRemoveTagRuntime({
      globalRef: harness.globalRef,
      source: "depot",
    }),
  ]);

  assert.equal(harness.activeCommands.size, 4);
  const duplicate = await startRoamRemoveTagRuntime({
    globalRef: harness.globalRef,
    source: "roamjs",
  });
  assert.equal(duplicate.status, "skipped");

  await roamJs.stop();
  await depot.stop();
  assert.equal(harness.activeCommands.size, 0);
});
