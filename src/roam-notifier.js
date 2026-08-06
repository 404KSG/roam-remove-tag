const TOAST_ID = "roam-remove-tag-toast";

const getMessage = ({ failed, selected, updated }) => {
  if (!selected) return "No blocks selected";
  if (failed) return `Updated ${updated} block(s) · ${failed} failed`;
  if (!updated) return "No matching tags found";
  return `Removed tags from ${updated} block(s)`;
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
      zIndex: "10000",
    });
    documentRef.body.appendChild(toast);
    hideTimer = setTimeoutRef(dispose, 2400);
  };

  notify.dispose = dispose;
  return notify;
};
