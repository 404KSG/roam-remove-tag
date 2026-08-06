(() => {
  // src/tag-cleaner.js
  var REMOVED_TOKEN = "\uE100";
  var finalizeRemovals = (text) => text.replace(
    new RegExp(`[ \\t]*${REMOVED_TOKEN}(?:[ \\t]*${REMOVED_TOKEN})*[ \\t]*`, "gu"),
    (match, offset, source) => {
      const before = source[offset - 1] || "";
      const after = source[offset + match.length] || "";
      if (!before || before === "\n" || !after || after === "\n") {
        return "";
      }
      if (/[([{>]/u.test(before) || /[)\]}>.,;!?，。！？:：]/u.test(after)) {
        return "";
      }
      return " ";
    }
  );
  var escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var getBacktickRunLength = (text, offset) => {
    let end = offset;
    while (text[end] === "`") end += 1;
    return end - offset;
  };
  var findCodeSpanEnd = (text, offset, openingLength) => {
    let cursor = offset + openingLength;
    while (cursor < text.length) {
      const nextBacktick = text.indexOf("`", cursor);
      if (nextBacktick === -1) return text.length;
      const closingLength = getBacktickRunLength(text, nextBacktick);
      const closesSpan = closingLength === openingLength || openingLength >= 3 && closingLength >= openingLength;
      if (closesSpan) return nextBacktick + closingLength;
      cursor = nextBacktick + closingLength;
    }
    return text.length;
  };
  var protectSegments = (text) => {
    const segments = [];
    let protectedText = "";
    let cursor = 0;
    const protect = (segment) => {
      const token = `\uE000${segments.length}\uE001`;
      segments.push(segment);
      protectedText += token;
    };
    while (cursor < text.length) {
      if (text[cursor] === "`") {
        const openingLength = getBacktickRunLength(text, cursor);
        const end = findCodeSpanEnd(text, cursor, openingLength);
        protect(text.slice(cursor, end));
        cursor = end;
        continue;
      }
      const url = text.slice(cursor).match(/^(?:https?:\/\/|www\.)[^\s<>()]+/iu)?.[0];
      if (url) {
        protect(url);
        cursor += url.length;
        continue;
      }
      protectedText += text[cursor];
      cursor += 1;
    }
    return {
      protectedText,
      restore: (value) => value.replace(/\uE000(\d+)\uE001/gu, (_, index) => segments[Number(index)])
    };
  };
  var cleanBlockText = ({ mode, text, pageTitle = "" }) => {
    if (typeof text !== "string" || !text) {
      return text;
    }
    if (mode !== "all" && mode !== "page") {
      throw new TypeError(`Unsupported clean mode: ${mode}`);
    }
    const normalizedPageTitle = pageTitle.trim();
    if (mode === "page" && !normalizedPageTitle) {
      return text;
    }
    const { protectedText, restore } = protectSegments(text);
    if (mode === "page") {
      const escapedTitle = escapeRegExp(normalizedPageTitle);
      let cleaned = protectedText.replace(
        new RegExp(`#\\[\\[${escapedTitle}\\]\\](::\\s*)?`, "gu"),
        REMOVED_TOKEN
      );
      if (!/\s/u.test(normalizedPageTitle)) {
        cleaned = cleaned.replace(
          new RegExp(
            `(^|[^\\p{L}\\p{N}_/#])#${escapedTitle}(?=$|[\\s)\\]}>,.;!?\uFF0C\u3002\uFF01\uFF1F:\uFF1A])`,
            "gu"
          ),
          `$1${REMOVED_TOKEN}`
        );
      }
      return restore(finalizeRemovals(cleaned));
    }
    return restore(
      finalizeRemovals(
        protectedText.replace(/\[\*\]\(\(\([^)]+\)\)\)/g, REMOVED_TOKEN).replace(/#\[\[[^\]]+\]\](::\s*)?/giu, REMOVED_TOKEN).replace(
          /(^|[^\p{L}\p{N}_/#])#[^\s#()[\]{}.,;!?，。！？:：]+/gu,
          `$1${REMOVED_TOKEN}`
        )
      )
    );
  };

  // src/plugin.js
  var BLOCK_PULL_PATTERN = "[:block/string {:block/page [:node/title]}]";
  var COMMANDS = [
    { label: "Remove Block's Page Tag", mode: "page" },
    { label: "Remove All Tags & Aliases", mode: "all" }
  ];
  var normalizeUid = (value) => {
    if (!value) {
      return null;
    }
    if (typeof value === "string") {
      return value.startsWith("block-") ? value.slice(6) : value;
    }
    if (typeof value === "object") {
      return normalizeUid(
        value.uid || value.id || value.blockUid || value.blockuid || value["block-uid"] || value.blockId || value.blockid || value["block-id"]
      );
    }
    return null;
  };
  var asArray = (value) => {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  };
  var getTargetUids = (context = {}, api) => {
    const candidates = [
      context["selected-uids"],
      context.selectedUids,
      context.uids,
      context.selection?.uids,
      context.blocks,
      context["block-uid"],
      context.blockUid,
      context.uid,
      context.block
    ];
    for (const candidate of candidates) {
      const uids = asArray(candidate).map(normalizeUid).filter(Boolean);
      if (uids.length) {
        return [...new Set(uids)];
      }
    }
    const selected = api.ui?.getSelectedBlocks?.() || [];
    const selectedUids = asArray(selected).map(normalizeUid).filter(Boolean);
    if (selectedUids.length) {
      return [...new Set(selectedUids)];
    }
    const focusedUid = normalizeUid(api.ui?.getFocusedBlock?.());
    return focusedUid ? [focusedUid] : [];
  };
  var createRoamRemoveTagPlugin = ({ api, notify = () => {
  } }) => {
    const registrations = [];
    const cleanBlock = async (uid, mode) => {
      const block = api.pull(BLOCK_PULL_PATTERN, [":block/uid", uid]);
      const text = block?.["block/string"] ?? block?.[":block/string"];
      if (typeof text !== "string") {
        return false;
      }
      const page = block?.["block/page"] ?? block?.[":block/page"];
      const cleaned = cleanBlockText({
        mode,
        pageTitle: page?.["node/title"] ?? page?.[":node/title"] ?? "",
        text
      });
      if (cleaned === text) {
        return false;
      }
      await api.updateBlock({ block: { uid, string: cleaned } });
      return true;
    };
    const runCommand = async (context, mode) => {
      const uids = getTargetUids(context, api);
      let updated = 0;
      let failed = 0;
      for (const uid of uids) {
        try {
          if (await cleanBlock(uid, mode)) {
            updated += 1;
          }
        } catch (error) {
          failed += 1;
          console.error(`[Roam Remove Tag] Failed to update ${uid}.`, error);
        }
      }
      notify({ failed, selected: uids.length, updated });
      return { failed, selected: uids.length, updated };
    };
    const unregisterCommands = () => {
      while (registrations.length) {
        const { commandId, label, menu } = registrations.shift();
        if (!menu?.removeCommand) continue;
        try {
          menu.removeCommand(commandId ?? { label });
        } catch (error) {
          console.error(`[Roam Remove Tag] Failed to remove "${label}".`, error);
        }
      }
    };
    return {
      onload: async () => {
        unregisterCommands();
        const menus = [api.ui.blockContextMenu, api.ui.msContextMenu].filter(
          (menu) => menu?.addCommand
        );
        try {
          for (const menu of menus) {
            for (const { label, mode } of COMMANDS) {
              const commandId = menu.addCommand({
                label,
                callback: (context) => runCommand(context, mode)
              });
              registrations.push({ commandId, label, menu });
            }
          }
        } catch (error) {
          unregisterCommands();
          throw error;
        }
      },
      onunload: async () => unregisterCommands()
    };
  };

  // src/roam-notifier.js
  var TOAST_CONTAINER_ID = "roam-remove-tag-toast-container";
  var getMessage = ({ failed, selected, updated }) => {
    if (!selected) return "No blocks selected";
    if (failed) return `Updated ${updated} block(s) \xB7 ${failed} failed`;
    if (!updated) return "No matching tags found";
    return `Removed tags from ${updated} block(s)`;
  };
  var getIntentClass = ({ failed, updated }) => {
    if (failed && updated) return "bp3-intent-warning";
    if (failed) return "bp3-intent-danger";
    if (updated) return "bp3-intent-success";
    return "";
  };
  var createRoamNotifier = ({
    documentRef = globalThis.document,
    setTimeoutRef = globalThis.setTimeout,
    clearTimeoutRef = globalThis.clearTimeout
  } = {}) => {
    let hideTimer = null;
    const dispose = () => {
      if (hideTimer) clearTimeoutRef(hideTimer);
      hideTimer = null;
      documentRef?.getElementById?.(TOAST_CONTAINER_ID)?.remove();
    };
    const notify = (result) => {
      console.info("[Roam Remove Tag]", result);
      if (!documentRef?.body) return;
      dispose();
      const container = documentRef.createElement("div");
      container.id = TOAST_CONTAINER_ID;
      container.className = "bp3-toast-container bp3-toast-container-bottom bp3-toast-container-right";
      container.setAttribute("aria-live", "polite");
      const intentClass = getIntentClass(result);
      const toast = documentRef.createElement("div");
      toast.className = `bp3-toast${intentClass ? ` ${intentClass}` : ""}`;
      toast.setAttribute("role", "status");
      const message = documentRef.createElement("span");
      message.className = "bp3-toast-message";
      message.textContent = getMessage(result);
      toast.appendChild(message);
      container.appendChild(toast);
      documentRef.body.appendChild(container);
      hideTimer = setTimeoutRef(dispose, 2400);
    };
    notify.dispose = dispose;
    return notify;
  };

  // src/runtime.js
  var RUNTIME_KEY = "__roamRemoveTagRuntime__";
  var LEGACY_INSTANCE_KEY = "__roamRemoveTagPlugin__";
  var QUEUE_KEY = "__roamRemoveTagRuntimeQueue__";
  var API_TIMEOUT_MS = 15e3;
  var API_POLL_MS = 250;
  var isApiReady = (api) => Boolean(
    api?.pull && api?.updateBlock && api?.ui?.blockContextMenu?.addCommand && api?.ui?.msContextMenu?.addCommand
  );
  var defaultSleep = (milliseconds) => new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));
  var waitForRoamApi = async ({
    globalRef,
    pollMs = API_POLL_MS,
    sleep = defaultSleep,
    timeoutMs = API_TIMEOUT_MS
  }) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() <= deadline) {
      if (isApiReady(globalRef?.roamAlphaAPI)) return globalRef.roamAlphaAPI;
      await sleep(pollMs);
    }
    throw new Error("Roam Alpha API did not become ready within 15 seconds.");
  };
  var runExclusive = (globalRef, operation) => {
    const previous = globalRef[QUEUE_KEY] || Promise.resolve();
    const current = previous.catch(() => {
    }).then(operation);
    const gate = current.then(
      () => {
      },
      () => {
      }
    );
    globalRef[QUEUE_KEY] = gate;
    gate.finally(() => {
      if (globalRef[QUEUE_KEY] === gate) delete globalRef[QUEUE_KEY];
    });
    return current;
  };
  var stopLegacyInstance = async (globalRef) => {
    const legacy = globalRef[LEGACY_INSTANCE_KEY];
    if (!legacy) return;
    await legacy.onunload?.();
    if (globalRef[LEGACY_INSTANCE_KEY] === legacy) {
      delete globalRef[LEGACY_INSTANCE_KEY];
    }
  };
  var startRoamRemoveTagRuntime = ({ globalRef, source }) => {
    if (!globalRef) throw new TypeError("A browser global is required.");
    if (source !== "depot" && source !== "roamjs") {
      throw new TypeError(`Unsupported runtime source: ${source}`);
    }
    return runExclusive(globalRef, async () => {
      const current = globalRef[RUNTIME_KEY];
      if (source === "roamjs" && current?.source === "depot") {
        return { source, status: "skipped", stop: async () => {
        } };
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
        stop: () => runExclusive(globalRef, () => owner._shutdown())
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

  // src/roamjs-entry.js
  startRoamRemoveTagRuntime({ globalRef: window, source: "roamjs" }).then(({ status }) => {
    if (status === "skipped") {
      console.info("[Roam Remove Tag] Depot is already active; roam/js skipped.");
      return;
    }
    console.info("[Roam Remove Tag] Ready.");
  }).catch((error) => {
    console.error("[Roam Remove Tag] Failed to start.", error);
  });
})();
