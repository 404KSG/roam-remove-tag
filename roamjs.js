(() => {
  if (window.__roamRemoveTagInitialized__) {
    console.warn("[Roam Remove Tag] Already initialized.");
    return;
  }

  window.__roamRemoveTagInitialized__ = true;
  const blockCommandIds = [];
  const multiSelectCommandIds = [];

  const escapeRegExp = (value = "") =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const tidyLine = (line = "") =>
    line
      .replace(/\s+/g, " ")
      .replace(/\s+([,.;!?，。！？:：])/g, "$1")
      .replace(/\s+([\)\]\}])/g, "$1")
      .replace(/([\(\[\{])\s+/g, "$1")
      .trim();

  const tidyText = (text = "") =>
    text
      .split("\n")
      .map((line) => tidyLine(line))
      .join("\n")
      .trim();

  const stripAllTags = (text = "") =>
    tidyText(
      text
        .replace(/#\[\[[^\]]+\]\](::\s*)?/gi, " ")
        .replace(/#[^\s#()[\]{}.,;!?，。！？:：]+/g, " ")
    );

  const stripPageTags = (text = "", pageTitle = "") => {
    const title = pageTitle.trim();
    if (!title) {
      return text;
    }

    const escapedTitle = escapeRegExp(title);
    const escapedCompact = escapeRegExp(title.replace(/\s+/g, ""));

    return tidyText(
      text
        .replace(
          new RegExp(`#\\[\\[${escapedTitle}\\]\\](::\\s*)?`, "gi"),
          " "
        )
        .replace(
          new RegExp(
            `#${escapedCompact}(?=$|[\\s)\\]}.,;!?:，。！？:：])`,
            "gi"
          ),
          " "
        )
    );
  };

  const normalizeUid = (value) => {
    if (!value) {
      return null;
    }
    if (typeof value === "string") {
      return value.startsWith("block-") ? value.slice(6) : value;
    }
    if (typeof value === "object") {
      const candidate =
        value.uid ||
        value.id ||
        value.blockUid ||
        value["block-uid"] ||
        value.blockId ||
        value["block-id"];
      return candidate ? normalizeUid(candidate) : null;
    }
    return null;
  };

  const ensureArray = (candidate) => {
    if (!candidate) {
      return [];
    }
    if (Array.isArray(candidate)) {
      return candidate;
    }
    return [candidate];
  };

  const dedupe = (values = []) => [...new Set(values)];

  const extractBlockUidsFromMultiSelect = (context = {}) =>
    ensureArray(context.blocks || context["blocks"])
      .map((entry) =>
        normalizeUid(
          entry?.uid ||
            entry?.id ||
            entry?.blockUid ||
            entry?.blockuid ||
            entry?.blockId ||
            entry?.blockid ||
            entry?.["block-uid"] ||
            entry?.["block-id"]
        )
      )
      .filter(Boolean);

  const getBlockUidsFromContext = (context = {}) => {
    const sources = [
      context["selected-uids"],
      context.selectedUids,
      context["uids"],
      context.uids,
      context["selection"]?.uids,
      context.selection?.uids,
    ];

    for (const source of sources) {
      const normalized = ensureArray(source)
        .map((entry) => normalizeUid(entry))
        .filter(Boolean);
      if (normalized.length) {
        return dedupe(normalized);
      }
    }

    const multiSelect = extractBlockUidsFromMultiSelect(context);
    if (multiSelect.length) {
      return dedupe(multiSelect);
    }

    const single = normalizeUid(
      context["block-uid"] ||
        context.blockUid ||
        context["blockUid"] ||
        context["block-id"] ||
        context.blockId ||
        context.uid ||
        context.block ||
        context["block"]
    );
    if (single) {
      return [single];
    }

    const selectionApi = window.roamAlphaAPI?.ui?.getSelectedBlocks?.();
    if (Array.isArray(selectionApi) && selectionApi.length) {
      const fromApi = selectionApi
        .map((entry) => normalizeUid(entry?.blockUid || entry?.uid))
        .filter(Boolean);
      if (fromApi.length) {
        return dedupe(fromApi);
      }
    }

    const focused = window.roamAlphaAPI?.ui?.getFocusedBlock?.();
    if (focused?.["block-uid"]) {
      return [normalizeUid(focused["block-uid"])].filter(Boolean);
    }

    return [];
  };

  const updateBlock = async (uid, mode) => {
    const block = window.roamAlphaAPI.pull(
      "[:block/string {:block/page [:node/title]}]",
      [":block/uid", uid]
    );
    const original = block?.["block/string"] ?? "";
    if (typeof original !== "string" || !original.length) {
      return false;
    }

    const pageTitle = block?.["block/page"]?.["node/title"] ?? "";
    const next =
      mode === "page"
        ? stripPageTags(original, pageTitle)
        : stripAllTags(original);

    if (next === original) {
      return false;
    }

    await window.roamAlphaAPI.updateBlock({
      block: {
        uid,
        string: next,
      },
    });
    return true;
  };

  const runCommand = async (context, mode) => {
    const uids = getBlockUidsFromContext(context);
    if (!uids.length) {
      console.warn("[Roam Remove Tag] No target blocks detected.", context);
      return;
    }

    let updated = 0;
    for (const uid of uids) {
      try {
        if (await updateBlock(uid, mode)) {
          updated += 1;
        }
      } catch (error) {
        console.error(`[Roam Remove Tag] Failed updating block ${uid}.`, error);
      }
    }

    if (updated) {
      console.log(`[Roam Remove Tag] Updated ${updated} block(s).`);
    } else {
      console.log("[Roam Remove Tag] No matching tags removed.");
    }
  };

  const addBlockCommand = (label, mode) => {
    if (!window.roamAlphaAPI?.ui?.blockContextMenu?.addCommand) {
      console.error("[Roam Remove Tag] blockContextMenu API unavailable.");
      return null;
    }

    return window.roamAlphaAPI.ui.blockContextMenu.addCommand({
      label,
      callback: (context) => runCommand(context, mode),
    });
  };

  const addMultiSelectCommand = (label, mode) => {
    if (!window.roamAlphaAPI?.ui?.msContextMenu?.addCommand) {
      console.error("[Roam Remove Tag] msContextMenu API unavailable.");
      return null;
    }

    return window.roamAlphaAPI.ui.msContextMenu.addCommand({
      label,
      callback: (context) => runCommand(context, mode),
    });
  };

  const removeBlockCommands = () => {
    if (!window.roamAlphaAPI?.ui?.blockContextMenu?.removeCommand) {
      blockCommandIds.length = 0;
      return;
    }

    blockCommandIds
      .filter(Boolean)
      .forEach((id) => {
        try {
          window.roamAlphaAPI.ui.blockContextMenu.removeCommand(id);
        } catch (error) {
          console.error(
            `[Roam Remove Tag] Failed removing block command ${id}.`,
            error
          );
        }
      });
    blockCommandIds.length = 0;
  };

  const removeMultiSelectCommands = () => {
    if (!window.roamAlphaAPI?.ui?.msContextMenu?.removeCommand) {
      multiSelectCommandIds.length = 0;
      return;
    }

    multiSelectCommandIds
      .filter(Boolean)
      .forEach((id) => {
        try {
          window.roamAlphaAPI.ui.msContextMenu.removeCommand(id);
        } catch (error) {
          console.error(
            `[Roam Remove Tag] Failed removing multi-select command ${id}.`,
            error
          );
        }
      });
    multiSelectCommandIds.length = 0;
  };

  const COMMANDS = [
    { label: "Remove Current Page Tags", mode: "page" },
    { label: "Remove All Block Tags", mode: "all" },
  ];

  const registerCommands = () => {
    removeBlockCommands();
    removeMultiSelectCommands();

    const addAndTrack = (adder, label, mode, collector) => {
      const id = adder(label, mode);
      if (id) {
        collector.push(id);
        return 1;
      }
      return 0;
    };

    let added = 0;
    const menus = [
      { adder: addBlockCommand, collector: blockCommandIds },
      { adder: addMultiSelectCommand, collector: multiSelectCommandIds },
    ];

    menus.forEach(({ adder, collector }) => {
      COMMANDS.forEach(({ label, mode }) => {
        added += addAndTrack(adder, label, mode, collector);
      });
    });

    if (added) {
      console.log(`[Roam Remove Tag] Commands registered (${added}).`);
    } else {
      console.warn("[Roam Remove Tag] No commands registered.");
    }
  };

  const removeCommands = () => {
    removeBlockCommands();
    removeMultiSelectCommands();
  };

  const init = () => {
    registerCommands();
  };

  const waitForAPI = () => {
    if (window.roamAlphaAPI?.ui?.blockContextMenu?.addCommand) {
      init();
    } else {
      setTimeout(waitForAPI, 500);
    }
  };

  waitForAPI();

  window.addEventListener("unload", () => {
    removeCommands();
    window.__roamRemoveTagInitialized__ = false;
  });

  window.roamRemoveTag = {
    refresh: init,
    unload: removeCommands,
  };
})();
