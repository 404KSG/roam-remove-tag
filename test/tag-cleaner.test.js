import assert from "node:assert/strict";
import test from "node:test";

import { cleanBlockText } from "../src/tag-cleaner.js";

test("all mode removes Roam tags and star aliases from one block", () => {
  const result = cleanBlockText({
    mode: "all",
    text: "Keep #simple and #[[Project Notes]] [*](((abc123XYZ))).",
  });

  assert.equal(result, "Keep and.");
});

test("all mode preserves URL fragments and inline code", () => {
  const result = cleanBlockText({
    mode: "all",
    text: "Docs https://example.com/#section and `#include` plus #remove.",
  });

  assert.equal(
    result,
    "Docs https://example.com/#section and `#include` plus."
  );
});

test("all mode preserves inline code delimited by any backtick run", () => {
  const result = cleanBlockText({
    mode: "all",
    text: "Keep ``#include`` and remove #tag.",
  });

  assert.equal(result, "Keep ``#include`` and remove.");
});

test("all mode conservatively preserves an unclosed code span", () => {
  const text = "Keep `#include and #tag.";

  assert.equal(cleanBlockText({ mode: "all", text }), text);
});

test("page mode removes only tags matching the target page", () => {
  const result = cleanBlockText({
    mode: "page",
    pageTitle: "Develop",
    text: "Keep #[[Other]]; remove #[[Develop]] and #Develop.",
  });

  assert.equal(result, "Keep #[[Other]]; remove and.");
});

test("page mode matches Roam page titles case-sensitively", () => {
  const result = cleanBlockText({
    mode: "page",
    pageTitle: "Apple",
    text: "Keep #[[apple]] and remove #[[Apple]].",
  });

  assert.equal(result, "Keep #[[apple]] and remove.");
});

test("all mode supports Unicode tags without treating an embedded hash as a tag", () => {
  const result = cleanBlockText({
    mode: "all",
    text: "Keep issue#123; remove #标签 and #C++.",
  });

  assert.equal(result, "Keep issue#123; remove and.");
});

test("a block without matching tags is returned byte-for-byte unchanged", () => {
  const text = "Keep  intentional spacing\n  and indentation";

  assert.equal(cleanBlockText({ mode: "all", text }), text);
  assert.equal(
    cleanBlockText({ mode: "page", pageTitle: "Develop", text }),
    text
  );
});

test("all mode recognizes tags after Unicode and structural punctuation", () => {
  const result = cleanBlockText({
    mode: "all",
    text: "Remove —#标签 and )#tag; keep issue#123.",
  });

  assert.equal(result, "Remove — and ); keep issue#123.");
});
