// Exercise TinyTalk's actual React panel and bundle in headless Chrome.
// Decky widgets, Steam and the microphone are simulated. Set TINYTALK_LAB=1
// to transcribe a synthetic fixture through the real Python and Rust code.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");
const { buildSync } = require("esbuild");
const native = process.env.TINYTALK_LAB === "1";
const runtime = buildSync({
  stdin: {
    contents: [
      ["SP_REACT", "react"],
      ["SP_JSX", "react/jsx-runtime"],
      ["Client", "react-dom/client"],
    ]
      .map(
        ([name, spec]) =>
          "window." +
          name +
          "=require(" +
          JSON.stringify(require.resolve(spec)) +
          ");",
      )
      .join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "browser",
}).outputFiles[0].text;

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      locale: "ru-RU",
      viewport: { width: 1280, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("https://tinytalk.test/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<div id="panel" style="width:335px"></div><div id="modal"></div><input type="search" id="search">',
      }),
    );
    await page.exposeFunction("recognize", (...args) => {
      if (!native)
        return { text: args[1]?.words.length ? "Witcher 3" : "Вечер три." };
      return JSON.parse(
        execFileSync("python3", ["tests/hints/pipeline.py"], {
          input: JSON.stringify(args),
          encoding: "utf8",
        }),
      );
    });
    const mount = async () => {
      await page.goto("https://tinytalk.test/");
      await page.addScriptTag({ content: runtime });
      await page.evaluate(
        async (bundle) => {
          const { createElement: el, cloneElement } = window.SP_REACT;
          const dropdown = ({
            label,
            menuLabel,
            rgOptions,
            selectedOption,
            disabled,
            onChange,
          }) =>
            el(
              "select",
              {
                "aria-label": label || menuLabel,
                value: String(selectedOption),
                disabled,
                onChange: (e) =>
                  onChange(
                    rgOptions.find((o) => String(o.data) === e.target.value),
                  ),
              },
              rgOptions.map((o) =>
                el("option", { key: o.data, value: o.data }, o.label),
              ),
            );
          const button = ({ children, onClick, disabled }) =>
            el("button", { onClick, disabled }, children);
          const api = {
            _version: 3,
            callable:
              (method) =>
              async (...args) => {
                window.calls.push([method, ...args]);
                if (method === "finish") return window.recognize(...args);
                return "ok";
              },
            toaster: {
              toast({ body }) {
                window.notice = body;
              },
            },
          };
          Object.assign(window, {
            calls: [],
            __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:
              { connect: () => api },
            DFL: {
              staticClasses: {},
              PanelSection: ({ children, title }) =>
                el("section", null, title, children),
              PanelSectionRow: ({ children }) => el("div", null, children),
              ToggleField: ({
                label,
                description,
                checked,
                disabled,
                onChange,
              }) =>
                el(
                  "label",
                  null,
                  label,
                  el("input", {
                    type: "checkbox",
                    checked,
                    disabled,
                    onChange: (e) => onChange(e.target.checked),
                  }),
                  description,
                ),
              Dropdown: dropdown,
              DropdownItem: dropdown,
              ButtonItem: button,
              DialogButton: button,
              TextField: ({ label, value, onChange }) =>
                el("input", { "aria-label": label, value, onChange }),
              ConfirmModal: ({
                children,
                closeModal,
                strTitle,
                strOKButtonText,
                strCancelButtonText,
                bOKDisabled,
                onOK,
              }) =>
                el(
                  "div",
                  { role: "dialog" },
                  strTitle,
                  children,
                  el(
                    "button",
                    {
                      disabled: bOKDisabled,
                      onClick: () => {
                        onOK();
                        closeModal();
                      },
                    },
                    strOKButtonText,
                  ),
                  el("button", { onClick: closeModal }, strCancelButtonText),
                ),
              showModal: (child) => {
                const root = window.Client.createRoot(
                  document.querySelector("#modal"),
                );
                let resolve;
                const ClosedPromise = new Promise((r) => (resolve = r));
                const Close = () => {
                  root.unmount();
                  resolve();
                };
                root.render(cloneElement(child, { closeModal: Close }));
                return { ClosedPromise, Close };
              },
            },
            SteamClient: {
              Input: {
                RegisterForControllerInputMessages(fn) {
                  window.press = fn;
                  return { unregister() {} };
                },
              },
            },
          });
          const url = URL.createObjectURL(
            new Blob([bundle], { type: "text/javascript" }),
          );
          window.plugin = (await import(url)).default();
          const root = window.Client.createRoot(
            document.querySelector("#panel"),
          );
          root.render(window.plugin.content);
        },
        fs.readFileSync("dist/index.js", "utf8"),
      );
      await page.getByText("Подсказки", { exact: false }).first().waitFor();
    };
    const btn = (name) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    const dialog = page.getByRole("dialog");
    const open = async () => {
      await btn(/Мои слова/).click();
      await dialog.waitFor();
    };
    const name = page.getByLabel("Как писать");
    const spoken = page.getByLabel(/Как произносите/);
    const dictate = async (expected) => {
      await page.locator("#search").fill("");
      await page.locator("#search").focus();
      await page.evaluate(() => {
        window.notice = null;
        window.press(1, 45, true);
        window.press(1, 45, false);
      });
      await page.waitForFunction(
        () => window.notice === "Текст вставлен",
        null,
        { timeout: 5000 },
      );
      assert.equal(await page.locator("#search").inputValue(), expected);
      return page.evaluate(() => window.calls.at(-1));
    };
    await mount();
    assert.match(
      await page.locator("#panel").innerText(),
      /Список игр недоступен/,
    );
    assert.deepEqual(await dictate("Вечер три."), ["finish", "ru"]);
    await open();
    assert.ok(await btn("Добавить").isDisabled());
    await page.evaluate(() => window.press(1, 45, true));
    assert.equal(await page.evaluate(() => window.calls.at(-1)[0]), "finish");
    await name.fill("ab");
    assert.ok(await btn("Добавить").isDisabled());
    await name.fill("Witcher 3");
    await spoken.fill("Витчер три");
    await btn("Добавить").click();
    await dialog.waitFor({ state: "detached" });
    await mount();
    assert.match(await btn(/Мои слова/).innerText(), /1\/32/);
    assert.deepEqual(await dictate("Witcher 3"), [
      "finish",
      "ru",
      {
        strength: 2,
        search: true,
        games: [],
        words: ["Witcher 3 = Витчер три"],
      },
    ]);
    assert.match(
      await page.locator("#panel").innerText(),
      /Подсказки для поиска/,
    );
    await open();
    await name.fill("witcher 3");
    assert.ok(await btn("Добавить").isDisabled());
    await page.getByLabel("Выберите слово").selectOption("0");
    assert.equal(await spoken.inputValue(), "Витчер три");
    await spoken.fill("Витчер 3");
    await btn("Сохранить").click();
    await page.getByLabel("Сила").selectOption("3");
    await page.getByLabel("Режим").selectOption("off");
    assert.deepEqual(await dictate("Вечер три."), ["finish", "ru"]);
    await mount();
    assert.equal(await page.getByLabel("Режим").inputValue(), "off");
    await page.getByLabel("Режим").selectOption("games");
    assert.equal(await page.getByLabel("Сила").inputValue(), "3");
    await open();
    await page.getByLabel("Выберите слово").selectOption("0");
    assert.equal(await spoken.inputValue(), "Витчер 3");
    await btn("Удалить слово…").click();
    await btn("Отмена").click();
    await open();
    await page.getByLabel("Выберите слово").selectOption("0");
    await btn("Удалить слово…").click();
    await btn("Удалить").click();
    await mount();
    assert.match(await btn(/Мои слова/).innerText(), /0\/32/);
    assert.deepEqual(await dictate("Вечер три."), ["finish", "ru"]);
    assert.match(await page.locator("#panel").innerText(), /Без подсказок/);
    assert.deepEqual(errors, []);
    console.log(
      "Panel, validation, restart, word editing/removal, opt-out and field insertion passed",
      native ? "with host TinyASR" : "with mock worker",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
