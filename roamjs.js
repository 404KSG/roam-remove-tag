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
  var protectSegments = (text) => {
    const segments = [];
    const protectedText = text.replace(
      /```[\s\S]*?```|`[^`\n]*`|(?:https?:\/\/|www\.)[^\s<>()]+/giu,
      (segment) => {
        const token = `\uE000${segments.length}\uE001`;
        segments.push(segment);
        return token;
      }
    );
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
        new RegExp(`#\\[\\[${escapedTitle}\\]\\](::\\s*)?`, "giu"),
        REMOVED_TOKEN
      );
      if (!/\s/u.test(normalizedPageTitle)) {
        cleaned = cleaned.replace(
          new RegExp(
            `(^|[^\\p{L}\\p{N}_/#])#${escapedTitle}(?=$|[\\s)\\]}>,.;!?\uFF0C\u3002\uFF01\uFF1F:\uFF1A])`,
            "giu"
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
    { label: "Remove Current Page Tag", mode: "page" },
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
        for (const menu of menus) {
          for (const { label, mode } of COMMANDS) {
            const commandId = menu.addCommand({
              label,
              callback: (context) => runCommand(context, mode)
            });
            registrations.push({ commandId, label, menu });
          }
        }
      },
      onunload: async () => unregisterCommands()
    };
  };

  // src/roam-notifier.js
  var TOAST_ID = "roam-remove-tag-toast";
  var getMessage = ({ failed, selected, updated }) => {
    if (!selected) return "No blocks selected";
    if (failed) return `Updated ${updated} block(s) \xB7 ${failed} failed`;
    if (!updated) return "No matching tags found";
    return `Removed tags from ${updated} block(s)`;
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
      documentRef?.getElementById?.(TOAST_ID)?.remove();
    };
    const notify = (result) => {
      console.info("[Roam Remove Tag]", result);
      if (!documentRef?.body) return;
      dispose();
      const toast = documentRef.createElement("div");
      toast.id = TOAST_ID;
      toast.setAttribute("role", "status");
      toast.textContent = getMessage(result);
      Object.assign(toast.style, {
        background: "#394b59",
        borderRadius: "3px",
        bottom: "24px",
        boxShadow: "0 2px 8px rgba(16, 22, 26, 0.24)",
        color: "#f5f8fa",
        fontFamily: "var(--roam-font-family, -apple-system, BlinkMacSystemFont, sans-serif)",
        fontSize: "13px",
        fontWeight: "500",
        lineHeight: "18px",
        padding: "8px 12px",
        position: "fixed",
        right: "24px",
        zIndex: "10000"
      });
      documentRef.body.appendChild(toast);
      hideTimer = setTimeoutRef(dispose, 2400);
    };
    notify.dispose = dispose;
    return notify;
  };

  // src/roamjs-entry.js
  var INSTANCE_KEY = "__roamRemoveTagPlugin__";
  var API_TIMEOUT_MS = 15e3;
  var API_POLL_MS = 250;
  var sleep = (milliseconds) => new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));
  var waitForRoamApi = async () => {
    const deadline = Date.now() + API_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const api = window.roamAlphaAPI;
      if (api?.pull && api?.updateBlock && api?.ui?.blockContextMenu?.addCommand && api?.ui?.msContextMenu?.addCommand) {
        return api;
      }
      await sleep(API_POLL_MS);
    }
    throw new Error("Roam Alpha API did not become ready within 15 seconds.");
  };
  var start = async () => {
    await window[INSTANCE_KEY]?.onunload?.();
    const api = await waitForRoamApi();
    const notifier = createRoamNotifier();
    const plugin = createRoamRemoveTagPlugin({ api, notify: notifier });
    const instance = {
      onload: plugin.onload,
      onunload: async () => {
        await plugin.onunload();
        notifier.dispose();
      }
    };
    await instance.onload();
    window[INSTANCE_KEY] = instance;
    console.info("[Roam Remove Tag] Ready.");
  };
  start().catch((error) => {
    console.error("[Roam Remove Tag] Failed to start.", error);
  });
})();
