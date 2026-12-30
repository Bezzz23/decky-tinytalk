import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
let press, copied, inserted, disconnected, field;
const calls = [];
const api = {
  _version: 3,
  callable:
    (method) =>
    async (...args) => {
      calls.push([method, ...args]);
      return method === "finish" ? { text: "Привет, мир!" } : "ok";
    },
  toaster: { toast() {} },
};
globalThis.window = Object.assign(globalThis, {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => api,
  },
  SteamClient: {
    Input: {
      RegisterForControllerInputMessages(fn) {
        press = fn;
        return {
          unregister() {
            disconnected = true;
          },
        };
      },
    },
  },
  HTMLTextAreaElement: class {
    tagName = "TEXTAREA";
    type = "textarea";
    ownerDocument = document;
    addEventListener() {}
    removeEventListener() {}
  },
  HTMLInputElement: class {},
  SP_JSX: { jsx() {}, jsxs() {} },
  DFL: { staticClasses: {} },
  localStorage: { getItem: (k) => (k.endsWith("lang") ? "ru" : null) },
  document: {
    get activeElement() {
      return field;
    },
    hasFocus: () => true,
    execCommand(cmd, _, value) {
      if (cmd === "insertText") inserted = value;
      return true;
    },
  },
});
Object.defineProperty(navigator, "clipboard", {
  value: {
    writeText: async (text) => {
      copied = text;
    },
  },
});
const plugin = (await import("../dist/index.js")).default();
press(1, 44, true);
press(1, 45, true);
press(1, 45, true);
press(2, 45, false);
assert.deepEqual(calls, [["start"]]);
press(1, 45, false);
await tick();
assert.deepEqual(calls[1], ["finish", "ru"]);
assert.equal(copied, "Привет, мир!");
field = new HTMLTextAreaElement();
press(1, 45, true);
press(1, 45, false);
await tick();
assert.equal(inserted, copied);
inserted = null;
press(1, 45, true);
field = new HTMLTextAreaElement();
press(1, 45, false);
await tick();
assert.equal(inserted, null);
plugin.onDismount();
assert.ok(disconnected);
assert.equal(calls.at(-1)[0], "cancel");
console.log(
  "Controller ownership, release, clipboard, focus change and teardown passed",
);
