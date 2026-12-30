import { copyText } from "./clipboard";

interface Keyboard {
  m_currentVirtualKeyboardRef?: {
    BIsActive?(): boolean;
    BIsElementValidForInput?(): boolean;
  };
  IsShowingVirtualKeyboard?: { Value: boolean };
  HandleVirtualKeyDown?(text: string, shift: boolean): void;
}
interface SteamWindow {
  LocationPathName?: string;
  MainRunningAppID?: number;
  BrowserWindow?: Window;
  m_BrowserWindow?: Window;
  VirtualKeyboardManager?: Keyboard;
  m_VirtualKeyboardManager?: Keyboard;
}

function read<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

function focusedElement(doc: Document): HTMLElement | null {
  let el = doc.activeElement;
  while (el) {
    const next =
      el.shadowRoot?.activeElement ??
      (el.tagName === "IFRAME"
        ? (el as HTMLIFrameElement).contentDocument?.activeElement
        : null);
    if (!next) break;
    el = next;
  }
  return el as HTMLElement | null;
}

function editor(
  el?: HTMLElement | null,
): HTMLElement | "blocked" | "protected" | null {
  if (!el) return null;
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
    const input = el as HTMLInputElement | HTMLTextAreaElement;
    if (input.type === "password") return "protected";
    if (
      input.disabled ||
      input.readOnly ||
      !["text", "search", "url", "tel", "email", "textarea"].includes(
        input.type,
      )
    )
      return "blocked";
    return input;
  }
  return el.isContentEditable ? el : null;
}

// Steam's keyboard and the Quick Access plugin can live in distinct windows.
// Use only the current target, never the keyboard's last active reference.
export function capture() {
  const instance: SteamWindow | undefined =
    read(() => window.SteamUIStore?.GetFocusedWindowInstance?.()) ??
    read(() => window.SteamUIStore?.ActiveWindowInstance);
  const doc =
    read(
      () => (instance?.BrowserWindow ?? instance?.m_BrowserWindow)?.document,
    ) ?? document;
  const keyboard = read(
    () =>
      instance?.VirtualKeyboardManager ?? instance?.m_VirtualKeyboardManager,
  );
  const ref = read(() => keyboard?.m_currentVirtualKeyboardRef);
  // Gamescope may show a standalone /keyboard route instead of inline keys.
  const overlay = read(() => instance?.LocationPathName === "/keyboard") === true;
  const app = read(() => instance?.MainRunningAppID);
  const open =
    overlay ||
    (read(
      () => ref?.BIsActive?.() ?? keyboard?.IsShowingVirtualKeyboard?.Value,
    ) === true &&
      read(() => ref?.BIsElementValidForInput?.() ?? true) === true);
  const target = editor(read(() => focusedElement(doc)));
  return { instance, doc, target, keyboard, ref, open, overlay, app };
}

function insert(el: HTMLElement, text: string) {
  const doc = el.ownerDocument;
  const input =
    el.tagName === "INPUT" || el.tagName === "TEXTAREA"
      ? (el as HTMLInputElement | HTMLTextAreaElement)
      : null;
  const value = () => (input ? input.value : el.textContent);
  const before = value();
  let changed = false;
  const mark = () => {
    changed = true;
  };
  el.addEventListener("input", mark, true);
  try {
    read(() => doc.execCommand("insertText", false, text));
    if (changed || value() !== before) return true;
  } finally {
    el.removeEventListener("input", mark, true);
  }
  if (
    !input ||
    input.selectionStart === null ||
    input.selectionEnd === null ||
    focusedElement(doc) !== el
  )
    return false;
  const { selectionStart: start, selectionEnd: end, maxLength } = input;
  if (
    maxLength >= 0 &&
    input.value.length - (end - start) + text.length > maxLength
  )
    return false;
  // setRangeText bypasses React's value tracker. Notify controlled fields
  // in the element's own realm after replacing just the selected range.
  input.setRangeText(text, start, end, "end");
  const EventClass = doc.defaultView?.InputEvent ?? InputEvent;
  input.dispatchEvent(
    new EventClass("input", {
      bubbles: true,
      composed: true,
      inputType: "insertText",
      data: text,
    }),
  );
  return true;
}

export async function deliver(
  start: ReturnType<typeof capture>,
  raw: string,
  automatic: boolean,
) {
  const text = raw.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if (!text) return "silent";
  const now = capture();
  if (start.target === "protected" || now.target === "protected")
    return "protected";
  const same =
    start.app === now.app &&
    start.overlay === now.overlay &&
    start.doc === now.doc &&
    start.instance === now.instance &&
    start.target === now.target &&
    start.ref === now.ref &&
    start.keyboard === now.keyboard;
  if (automatic && same && now.target !== "blocked") {
    const field = now.target;
    if (field && now.doc.hasFocus() && read(() => insert(field, text)))
      return "inserted";
    // The Steam keyboard can own focus while the destination is in a
    // separate browser view. Do not send control keys or retry a void call.
    if (
      now.open &&
      start.open &&
      now.keyboard &&
      !/^(Enter|Tab|Backspace|Arrow(Left|Right|Up|Down)|VK(Close|Done|Paste))$/.test(
        text,
      )
    ) {
      try {
        if (now.keyboard.HandleVirtualKeyDown) {
          now.keyboard.HandleVirtualKeyDown(text, false);
          return "routed";
        }
        if (
          typeof SteamClient.Input.ControllerKeyboardSendText === "function"
        ) {
          SteamClient.Input.ControllerKeyboardSendText(text);
          return "routed";
        }
      } catch {
        /* clipboard only */
      }
    }
  }
  return (await copyText(raw)) ? "copied" : "clipboard";
}
