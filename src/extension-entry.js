import { startRoamRemoveTagRuntime } from "./runtime.js";

let runtime = null;

export default {
  onload: async () => {
    await runtime?.stop?.();
    runtime = await startRoamRemoveTagRuntime({
      globalRef: window,
      source: "depot",
    });
  },

  onunload: async () => {
    await runtime?.stop?.();
    runtime = null;
  },
};
