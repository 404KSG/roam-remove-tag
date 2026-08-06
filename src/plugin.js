import { cleanBlockText } from "./tag-cleaner.js";

const BLOCK_PULL_PATTERN =
  "[:block/string {:block/page [:node/title]}]";

const COMMANDS = [
  { label: "Remove Block's Page Tag", mode: "page" },
  { label: "Remove All Tags & Aliases", mode: "all" },
];

const normalizeUid = (value) => {
  if (!value) {
    return null;
  }
  if (typeof value === "string") {
    return value.startsWith("block-") ? value.slice(6) : value;
  }
  if (typeof value === "object") {
    return normalizeUid(
      value.uid ||
        value.id ||
        value.blockUid ||
        value.blockuid ||
        value["block-uid"] ||
        value.blockId ||
        value.blockid ||
        value["block-id"]
    );
  }
  return null;
};

const asArray = (value) => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

const getTargetUids = (context = {}, api) => {
  const candidates = [
    context["selected-uids"],
    context.selectedUids,
    context.uids,
    context.selection?.uids,
    context.blocks,
    context["block-uid"],
    context.blockUid,
    context.uid,
    context.block,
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

export const createRoamRemoveTagPlugin = ({ api, notify = () => {} }) => {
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
      text,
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
              callback: (context) => runCommand(context, mode),
            });
            registrations.push({ commandId, label, menu });
          }
        }
      } catch (error) {
        unregisterCommands();
        throw error;
      }
    },
    onunload: async () => unregisterCommands(),
  };
};
