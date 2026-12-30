import { callable, definePlugin, toaster } from "@decky/api";
import {
  DropdownItem,
  PanelSection,
  PanelSectionRow,
  ToggleField,
  staticClasses,
} from "@decky/ui";
import { useSyncExternalStore } from "react";
import { copyText } from "./clipboard";

const start = callable<[], string>("start");
const finish = callable<[string], { text?: string; error?: string }>("finish");
const cancel = callable<[], void>("cancel");
const ru = navigator.language.startsWith("ru");
const t = (en: string, r: string) => (ru ? r : en);
const messages: Record<string, string> = {
  idle: t("Ready", "Готово"),
  recording: t("Listening · release to finish", "Слушаю · отпустите кнопку"),
  working: t("Transcribing…", "Распознаю…"),
  copied: t(
    "Copied · paste with Ctrl+V",
    "Скопировано · вставьте через Ctrl+V",
  ),
  inserted: t("Text inserted", "Текст вставлен"),
  short: t("Hold a little longer", "Удерживайте дольше"),
  silent: t("No speech detected", "Речь не обнаружена"),
  mic: t(
    "Check the default microphone and PipeWire",
    "Проверьте микрофон и PipeWire",
  ),
  engine: t("Check the plugin installation", "Проверьте установку плагина"),
  expired: t("30 s limit · recording discarded", "Лимит 30 с · запись удалена"),
  clipboard: t("Clipboard unavailable", "Буфер обмена недоступен"),
  input: t(
    "Controller unavailable · reload Decky",
    "Нет доступа к кнопкам · перезапустите Decky",
  ),
  busy: t("Recorder busy", "Микрофон занят"),
};
const grips = [
  { data: 45, label: "R4" },
  { data: 44, label: "L4" },
  { data: 33, label: "R5" },
  { data: 32, label: "L5" },
];
const languages = [
  { data: "auto", label: t("Automatic", "Автоматически") },
  { data: "ru", label: "Русский" },
  { data: "en", label: "English" },
  { data: "uk", label: "Українська" },
];

function field() {
  const e = document.activeElement;
  return (e instanceof HTMLTextAreaElement ||
    (e instanceof HTMLInputElement && ["text", "search"].includes(e.type))) &&
    !e.disabled &&
    !e.readOnly
    ? e
    : null;
}

export default definePlugin(() => {
  const key = "tinytalk.v1.";
  let lang =
    languages.find((x) => x.data === localStorage.getItem(key + "lang"))
      ?.data ?? (ru ? "ru" : "auto");
  let grip =
    grips.find((x) => String(x.data) === localStorage.getItem(key + "grip"))
      ?.data ?? 45;
  let insert = localStorage.getItem(key + "insert") !== "false";
  let enabled = localStorage.getItem(key + "enabled") !== "false";
  let owner: number | null = null;
  let target: ReturnType<typeof field> = null;
  let pending: Promise<string>;
  let timer: number;
  let disposed = false;
  let status = "idle";
  let revision = 0;
  const listeners = new Set<() => void>();
  const notify = () => {
    revision++;
    listeners.forEach((fn) => fn());
  };
  function show(next: string) {
    if (disposed) return;
    status = next;
    notify();
    if (next !== "working")
      toaster.toast({
        title: "TinyTalk",
        body: messages[next],
        duration: 1800,
      });
  }
  async function release() {
    window.clearTimeout(timer);
    owner = null;
    show("working");
    try {
      const result = await pending;
      if (disposed) return;
      if (result !== "ok") return show(result);
      const { text, error } = await finish(lang);
      if (disposed) return;
      if (!text) return show(error || "silent");
      if (insert && target && field() === target && document.hasFocus()) {
        try {
          if (document.execCommand("insertText", false, text))
            return show("inserted");
        } catch {
          /* clipboard fallback */
        }
      }
      show((await copyText(text)) ? "copied" : "clipboard");
    } catch {
      show("engine");
    } finally {
      target = null;
    }
  }
  function press(id: number, button: number, down: boolean) {
    if (disposed || !enabled || button !== grip || status === "working") return;
    if (!down) {
      if (owner === id) void release();
      return;
    }
    if (owner !== null) return;
    owner = id;
    target = field();
    pending = start().catch(() => "mic");
    show("recording");
    timer = window.setTimeout(() => {
      owner = null;
      target = null;
      void cancel().catch(() => {});
      show("expired");
    }, 30000);
  }
  let subscription: { unregister(): void } | undefined;
  try {
    subscription = SteamClient.Input.RegisterForControllerInputMessages(press);
  } catch {
    status = "input";
  }
  function save(name: string, value: string | number | boolean) {
    localStorage.setItem(key + name, String(value));
    notify();
  }
  function Panel() {
    useSyncExternalStore(
      (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      () => revision,
    );
    const busy = owner !== null || status === "working";
    return (
      <>
        <PanelSection>
          <PanelSectionRow>
            <div style={{ padding: "14px 0", lineHeight: 1.45 }}>
              <div
                style={{ color: busy ? "#ffbf72" : "#77dfc6", fontWeight: 600 }}
              >
                {enabled ? messages[status] : t("Paused", "Пауза")}
              </div>
              <div style={{ fontSize: 13, marginTop: 5, opacity: 0.85 }}>
                {t("Hold", "Удерживайте")}{" "}
                {grips.find((x) => x.data === grip)?.label}
                {t(
                  " to speak for up to 30 seconds.",
                  " для записи до 30 секунд.",
                )}
              </div>
            </div>
          </PanelSectionRow>
          <PanelSectionRow>
            <ToggleField
              label={t("Dictation", "Диктовка")}
              checked={enabled}
              disabled={busy}
              onChange={(v) => save("enabled", (enabled = v))}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <DropdownItem
              label={t("Grip", "Кнопка")}
              rgOptions={grips}
              selectedOption={grip}
              disabled={busy}
              onChange={(o) => save("grip", (grip = o.data))}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <DropdownItem
              label={t("Language", "Язык")}
              rgOptions={languages}
              selectedOption={lang}
              disabled={busy}
              onChange={(o) => save("lang", (lang = o.data))}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <ToggleField
              label={t("Insert in Steam", "Вставлять в Steam")}
              description={t(
                "Other fields use the clipboard. Clipboard history may retain text.",
                "В других полях используйте буфер обмена. Текст может остаться в его истории.",
              )}
              checked={insert}
              disabled={busy}
              onChange={(v) => save("insert", (insert = v))}
            />
          </PanelSectionRow>
        </PanelSection>
      </>
    );
  }
  return {
    name: "TinyTalk",
    titleView: <div className={staticClasses.Title}>TinyTalk</div>,
    content: <Panel />,
    icon: (
      <svg viewBox="0 0 24 24" width="1em" height="1em">
        <path
          d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    ),
    onDismount: () => {
      disposed = true;
      subscription?.unregister();
      window.clearTimeout(timer);
      void cancel().catch(() => {});
    },
  };
});
