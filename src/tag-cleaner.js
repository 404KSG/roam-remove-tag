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

const getBacktickRunLength = (text, offset) => {
  let end = offset;
  while (text[end] === "`") end += 1;
  return end - offset;
};

const findCodeSpanEnd = (text, offset, openingLength) => {
  let cursor = offset + openingLength;
  while (cursor < text.length) {
    const nextBacktick = text.indexOf("`", cursor);
    if (nextBacktick === -1) return text.length;

    const closingLength = getBacktickRunLength(text, nextBacktick);
    const closesSpan =
      closingLength === openingLength ||
      (openingLength >= 3 && closingLength >= openingLength);
    if (closesSpan) return nextBacktick + closingLength;
    cursor = nextBacktick + closingLength;
  }
  return text.length;
};

const protectSegments = (text) => {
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

    const url = text
      .slice(cursor)
      .match(/^(?:https?:\/\/|www\.)[^\s<>()]+/iu)?.[0];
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
      new RegExp(`#\\[\\[${escapedTitle}\\]\\](::\\s*)?`, "gu"),
      REMOVED_TOKEN
    );

    if (!/\s/u.test(normalizedPageTitle)) {
      cleaned = cleaned.replace(
        new RegExp(
          `(^|[^\\p{L}\\p{N}_/#])#${escapedTitle}(?=$|[\\s)\\]}>,.;!?，。！？:：])`,
          "gu"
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
