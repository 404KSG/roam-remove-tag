import { createRoamRemoveTagPlugin } from "./plugin.js";
import { createRoamNotifier } from "./roam-notifier.js";

const RUNTIME_KEY = "__roamRemoveTagRuntime__";
const LEGACY_INSTANCE_KEY = "__roamRemoveTagPlugin__";
const QUEUE_KEY = "__roamRemoveTagRuntimeQueue__";
const API_TIMEOUT_MS = 15_000;
const API_POLL_MS = 250;

const isApiReady = (api) =>
  Boolean(
    api?.pull &&
      api?.updateBlock &&
      api?.ui?.blockContextMenu?.addCommand &&
      api?.ui?.msContextMenu?.addCommand
  );

const defaultSleep = (milliseconds) =>
  new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));

export const waitForRoamApi = async ({
  globalRef,
  pollMs = API_POLL_MS,
  sleep = defaultSleep,
  timeoutMs = API_TIMEOUT_MS,
}) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    if (isApiReady(globalRef?.roamAlphaAPI)) return globalRef.roamAlphaAPI;
    await sleep(pollMs);
  }
  throw new Error("Roam Alpha API did not become ready within 15 seconds.");
};

const runExclusive = (globalRef, operation) => {
  const previous = globalRef[QUEUE_KEY] || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  const gate = current.then(
    () => {},
    () => {}
  );
  globalRef[QUEUE_KEY] = gate;
  gate.finally(() => {
    if (globalRef[QUEUE_KEY] === gate) delete globalRef[QUEUE_KEY];
  });
  return current;
};

const stopLegacyInstance = async (globalRef) => {
  const legacy = globalRef[LEGACY_INSTANCE_KEY];
  if (!legacy) return;
  await legacy.onunload?.();
  if (globalRef[LEGACY_INSTANCE_KEY] === legacy) {
    delete globalRef[LEGACY_INSTANCE_KEY];
  }
};

export const startRoamRemoveTagRuntime = ({ globalRef, source }) => {
  if (!globalRef) throw new TypeError("A browser global is required.");
  if (source !== "depot" && source !== "roamjs") {
    throw new TypeError(`Unsupported runtime source: ${source}`);
  }

  return runExclusive(globalRef, async () => {
    const current = globalRef[RUNTIME_KEY];
    if (source === "roamjs" && current?.source === "depot") {
      return { source, status: "skipped", stop: async () => {} };
    }

    const api = await waitForRoamApi({ globalRef });
    await stopLegacyInstance(globalRef);
    await current?._shutdown?.();

    const notifier = createRoamNotifier({ documentRef: globalRef.document });
    const plugin = createRoamRemoveTagPlugin({ api, notify: notifier });
    let stopped = false;
    const owner = {
      source,
      status: "running",
      _shutdown: async () => {
        if (stopped) return;
        stopped = true;
        await plugin.onunload();
        notifier.dispose();
        if (globalRef[RUNTIME_KEY] === owner) delete globalRef[RUNTIME_KEY];
      },
      stop: () => runExclusive(globalRef, () => owner._shutdown()),
    };

    try {
      await plugin.onload();
      globalRef[RUNTIME_KEY] = owner;
      return owner;
    } catch (error) {
      await owner._shutdown();
      throw error;
    }
  });
};
