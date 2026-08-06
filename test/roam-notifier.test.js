import assert from "node:assert/strict";
import test from "node:test";

import { createRoamNotifier } from "../src/roam-notifier.js";

const createDocumentHarness = () => {
  const nodesById = new Map();
  const createElement = (tagName) => ({
    tagName,
    children: [],
    className: "",
    id: "",
    attributes: {},
    appendChild(child) {
      this.children.push(child);
      if (child.id) nodesById.set(child.id, child);
    },
    remove() {
      if (this.id) nodesById.delete(this.id);
      this.removed = true;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  });
  const body = createElement("body");
  body.appendChild = (child) => {
    body.children.push(child);
    if (child.id) nodesById.set(child.id, child);
  };

  return {
    body,
    createElement,
    getElementById: (id) => nodesById.get(id) || null,
  };
};

test("notifications use Roam Blueprint toast styles and accessible status text", () => {
  const documentRef = createDocumentHarness();
  const notify = createRoamNotifier({
    documentRef,
    setTimeoutRef: () => 1,
  });

  notify({ failed: 0, selected: 2, updated: 2 });

  const container = documentRef.getElementById(
    "roam-remove-tag-toast-container"
  );
  const toast = container.children[0];
  assert.equal(
    container.className,
    "bp3-toast-container bp3-toast-container-bottom bp3-toast-container-right"
  );
  assert.equal(toast.className, "bp3-toast bp3-intent-success");
  assert.equal(toast.attributes.role, "status");
  assert.equal(toast.children[0].className, "bp3-toast-message");
  assert.equal(toast.children[0].textContent, "Removed tags from 2 block(s)");
  assert.deepEqual(toast.style, undefined);
});
