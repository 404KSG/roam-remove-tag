import { startRoamRemoveTagRuntime } from "./runtime.js";

startRoamRemoveTagRuntime({ globalRef: window, source: "roamjs" })
  .then(({ status }) => {
    if (status === "skipped") {
      console.info("[Roam Remove Tag] Depot is already active; roam/js skipped.");
      return;
    }
    console.info("[Roam Remove Tag] Ready.");
  })
  .catch((error) => {
    console.error("[Roam Remove Tag] Failed to start.", error);
  });
