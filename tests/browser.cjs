// Run against the compiled plugin, with only Steam and Decky simulated.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.route("https://tinytalk.test/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<iframe></iframe><input id="outside">',
      }),
    );
    await page.goto("https://tinytalk.test/");
    await page.evaluate(
      async (bundle) => {
        const win = document.querySelector("iframe").contentWindow;
        const instance = { BrowserWindow: win };
        const api = {
          _version: 3,
          callable: (method) => async () =>
            method === "finish" ? { text: "Москва" } : "ok",
          toaster: {
            toast({ body }) {
              window.notice = body;
            },
          },
        };
        Object.assign(window, {
          __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:
            { connect: () => api },
          DFL: { staticClasses: {} },
          SP_JSX: { jsx() {}, jsxs() {} },
          SteamClient: {
            Input: {
              RegisterForControllerInputMessages(fn) {
                window.press = fn;
                return { unregister() {} };
              },
            },
          },
          SteamUIStore: { GetFocusedWindowInstance: () => instance },
        });
        Object.defineProperty(navigator, "clipboard", {
          value: {
            writeText: async (text) => {
              window.copied = text;
            },
          },
        });
        const url = URL.createObjectURL(
          new Blob([bundle], { type: "text/javascript" }),
        );
        window.plugin = (await import(url)).default();
      },
      fs.readFileSync("dist/index.js", "utf8"),
    );
    for (const [markup, mode] of [
      ['<input type="search">', "native"],
      ["<textarea></textarea>", "fallback"],
      ["<input>", "noop"],
      ['<div contenteditable="true"></div>', "rich"],
      ["<input>", "switch"],
      ['<input type="password">', "password"],
      ["<input>", "shadow"],
    ]) {
      const actual = await page.evaluate(
        async ({ markup, mode }) => {
          const doc = document.querySelector("iframe").contentDocument;
          doc.body.innerHTML = '<section></section><input id="next">';
          const host = doc.querySelector("section");
          const root =
            mode === "shadow" ? host.attachShadow({ mode: "open" }) : host;
          root.innerHTML = markup;
          const el = root.firstChild;
          const next = doc.querySelector("#next");
          const seed = "До слова после";
          if (mode === "rich") el.textContent = seed;
          else el.value = seed;
          el.focus();
          if (mode === "rich") {
            const r = doc.createRange();
            r.setStart(el.firstChild, 3);
            r.setEnd(el.firstChild, 8);
            doc.getSelection().removeAllRanges();
            doc.getSelection().addRange(r);
          } else el.setSelectionRange(3, 8);
          if (mode === "fallback") doc.execCommand = () => false;
          else if (mode === "noop") doc.execCommand = () => true;
          else delete doc.execCommand;
          let changes = 0,
            blurs = 0;
          el.oninput = () => changes++;
          el.onblur = () => blurs++;
          window.copied = null;
          window.press(1, 45, true);
          window.press(1, 45, false);
          if (mode === "switch") next.focus();
          await new Promise((resolve) => setTimeout(resolve, 30));
          return [
            el.value ?? el.textContent,
            next.value,
            changes,
            blurs,
            window.copied,
            window.notice,
          ];
        },
        { markup, mode },
      );
      console.log(mode, actual);
      const skip = mode === "switch" || mode === "password";
      assert.deepEqual(actual.slice(0, 5), [
        skip ? "До слова после" : "До Москва после",
        "",
        skip ? 0 : 1,
        mode === "switch" ? 1 : 0,
        mode === "switch" ? "Москва" : null,
      ]);
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
