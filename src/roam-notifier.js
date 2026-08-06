const TOAST_CONTAINER_ID = "roam-remove-tag-toast-container";

const getMessage = ({ failed, selected, updated }) => {
  if (!selected) return "No blocks selected";
  if (failed) return `Updated ${updated} block(s) · ${failed} failed`;
  if (!updated) return "No matching tags found";
  return `Removed tags from ${updated} block(s)`;
};

const getIntentClass = ({ failed, updated }) => {
  if (failed && updated) return "bp3-intent-warning";
  if (failed) return "bp3-intent-danger";
  if (updated) return "bp3-intent-success";
  return "";
};

export const createRoamNotifier = ({
  documentRef = globalThis.document,
  setTimeoutRef = globalThis.setTimeout,
  clearTimeoutRef = globalThis.clearTimeout,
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
    container.className =
      "bp3-toast-container bp3-toast-container-bottom bp3-toast-container-right";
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
