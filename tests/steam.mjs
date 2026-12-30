import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
let press,
  result,
  clipboard,
  active,
  keyboard,
  text = "Привет, мир!";
const sent = [];
const api = {
  _version: 3,
  callable: (method) => async () => (method === "finish" ? { text } : "ok"),
  toaster: {
    toast({ body }) {
      result = body;
    },
  },
};
const shell = {
  activeElement: null,
  hasFocus: () => false,
  createElement() {
    return { style: {}, focus() {}, select() {}, remove() {} };
  },
  body: { appendChild() {} },
  execCommand() {
    return false;
  },
};
const steamDoc = {
  get activeElement() {
    return active;
  },
  hasFocus: () => true,
};
const instance = {
  BrowserWindow: { document: steamDoc },
  get VirtualKeyboardManager() {
    return keyboard;
  },
};
Object.assign(globalThis, {
  window: globalThis,
  document: shell,
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => api,
  },
  SteamClient: {
    Input: {
      RegisterForControllerInputMessages(fn) {
        press = fn;
        return { unregister() {} };
      },
      ControllerKeyboardSendText(value) {
        sent.push(value);
      },
    },
  },
  SteamUIStore: { GetFocusedWindowInstance: () => instance },
  HTMLElement: class {},
  HTMLTextAreaElement: class {},
  HTMLInputElement: class {},
  SP_JSX: { jsx() {}, jsxs() {} },
  DFL: { staticClasses: {} },
  localStorage: { getItem: () => null },
});
Object.defineProperty(navigator, "clipboard", {
  value: {
    writeText: async (value) => {
      clipboard = value;
    },
  },
});
const plugin = (await import("../dist/index.js")).default();
async function dictate(change = () => {}) {
  clipboard = null;
  sent.length = 0;
  press(1, 45, true);
  press(1, 45, false);
  change();
  await tick();
}
function opened() {
  return {
    m_currentVirtualKeyboardRef: {
      BIsActive: () => true,
      BIsElementValidForInput: () => true,
    },
    IsShowingVirtualKeyboard: { Value: true },
    HandleVirtualKeyDown(value) {
      sent.push(value);
    },
  };
}
keyboard = opened();
await dictate();
assert.deepEqual(sent, [text], result);
assert.equal(clipboard, null);
await dictate(() => {
  keyboard = opened();
});
assert.deepEqual(sent, []);
assert.equal(clipboard, text);
await dictate(() => {
  keyboard = null;
});
assert.deepEqual(sent, []);
keyboard = { IsShowingVirtualKeyboard: { Value: true } };
await dictate();
assert.deepEqual(sent, [text]);
text = "Hello\r\nworld";
await dictate();
assert.deepEqual(sent, ["Hello world"]);
keyboard = { IsShowingVirtualKeyboard: { Value: false } };
instance.LocationPathName = "/keyboard";
instance.MainRunningAppID = 1;
await dictate();
assert.deepEqual(sent, ["Hello world"]);
await dictate(() => {
  instance.MainRunningAppID = 2;
});
assert.deepEqual(sent, []);
delete instance.LocationPathName;
text = "Привет";
active = { tagName: "INPUT", type: "password", ownerDocument: steamDoc };
await dictate();
assert.deepEqual(sent, []);
assert.equal(clipboard, null);
active = null;
keyboard = null;
await dictate();
assert.deepEqual(sent, []);
assert.equal(clipboard, text);
plugin.onDismount();
console.log(
  "Steam keyboard routing, target changes, protected fields and clipboard passed",
);
