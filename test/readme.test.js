import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const readme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");

test("README media uses absolute HTTPS URLs for Roam Depot rendering", () => {
  const media = [...readme.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)]
    .map((match) => match[1])
    .filter((url) => /\.(?:gif|jpe?g|mov|mp4|png|svg|webp)(?:[?#].*)?$/i.test(url));
  assert.ok(media.length > 0, "README should keep its demo media");
  for (const url of media) assert.match(url, /^https:\/\//);
});
