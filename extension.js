import { createRoamRemoveTagPlugin } from "./src/plugin.js";
import { createRoamNotifier } from "./src/roam-notifier.js";

let plugin = null;
let notifier = null;

export default {
  onload: async () => {
    await plugin?.onunload?.();
    notifier?.dispose?.();

    const api = window.roamAlphaAPI;
    if (!api?.pull || !api?.updateBlock || !api?.ui) {
      throw new Error("[Roam Remove Tag] Roam Alpha API is unavailable.");
    }

    notifier = createRoamNotifier();
    plugin = createRoamRemoveTagPlugin({ api, notify: notifier });
    await plugin.onload();
  },

  onunload: async () => {
    await plugin?.onunload?.();
    notifier?.dispose?.();
    plugin = null;
    notifier = null;
  },
};
