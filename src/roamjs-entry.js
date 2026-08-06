import { createRoamRemoveTagPlugin } from "./plugin.js";
import { createRoamNotifier } from "./roam-notifier.js";

const INSTANCE_KEY = "__roamRemoveTagPlugin__";
const API_TIMEOUT_MS = 15_000;
const API_POLL_MS = 250;

const sleep = (milliseconds) =>
  new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));

const waitForRoamApi = async () => {
  const deadline = Date.now() + API_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const api = window.roamAlphaAPI;
    if (
      api?.pull &&
      api?.updateBlock &&
      api?.ui?.blockContextMenu?.addCommand &&
      api?.ui?.msContextMenu?.addCommand
    ) {
      return api;
    }
    await sleep(API_POLL_MS);
  }
  throw new Error("Roam Alpha API did not become ready within 15 seconds.");
};

const start = async () => {
  await window[INSTANCE_KEY]?.onunload?.();

  const api = await waitForRoamApi();
  const notifier = createRoamNotifier();
  const plugin = createRoamRemoveTagPlugin({ api, notify: notifier });
  const instance = {
    onload: plugin.onload,
    onunload: async () => {
      await plugin.onunload();
      notifier.dispose();
    },
  };

  await instance.onload();
  window[INSTANCE_KEY] = instance;
  console.info("[Roam Remove Tag] Ready.");
};

start().catch((error) => {
  console.error("[Roam Remove Tag] Failed to start.", error);
});
