const REMOVED_TOKEN = "\uE100";

const finalizeRemovals = (text) =>
  text.replace(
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

const escapeRegExp = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const protectSegments = (text) => {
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
    restore: (value) =>
      value.replace(/\uE000(\d+)\uE001/gu, (_, index) => segments[Number(index)]),
  };
};

export const cleanBlockText = ({ mode, text, pageTitle = "" }) => {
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
          `(^|[^\\p{L}\\p{N}_/#])#${escapedTitle}(?=$|[\\s)\\]}>,.;!?，。！？:：])`,
          "giu"
        ),
        `$1${REMOVED_TOKEN}`
      );
    }

    return restore(finalizeRemovals(cleaned));
  }

  return restore(
    finalizeRemovals(
      protectedText
      .replace(/\[\*\]\(\(\([^)]+\)\)\)/g, REMOVED_TOKEN)
      .replace(/#\[\[[^\]]+\]\](::\s*)?/giu, REMOVED_TOKEN)
      .replace(
        /(^|[^\p{L}\p{N}_/#])#[^\s#()[\]{}.,;!?，。！？:：]+/gu,
        `$1${REMOVED_TOKEN}`
      )
    )
  );
};
