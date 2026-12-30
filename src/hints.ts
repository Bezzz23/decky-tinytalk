import type { capture } from "./delivery";

export type HintSettings = {
  mode: "auto" | "off" | "games";
  library: boolean;
  strength: 1 | 2 | 3;
  words: string[];
};
export type HintRequest = Pick<HintSettings, "strength" | "words"> & {
  search: boolean;
  games: string[];
};

export const MAX_WORDS = 32;
export const MAX_LENGTH = 80;
const MAX_GAMES = 96;
type Target = ReturnType<typeof capture>;
type Overview = Window["appStore"]["allApps"][number];
type App = Partial<Overview> & Pick<Overview, "app_type" | "display_name">;

function read<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

function validName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_LENGTH &&
    !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(value) &&
    (value.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 3
  );
}

export function validWord(value: unknown): value is string {
  if (!validName(value)) return false;
  const parts = value.split("=");
  return parts.length <= 2 && parts.every(validName);
}

export function loadSettings(key: string): HintSettings {
  const defaults: HintSettings = {
    mode: "auto",
    strength: 2,
    library: true,
    words: [],
  };
  const source = read(() => localStorage.getItem(key));
  if (source === null) return defaults;
  const data =
    source && source.length <= 32768 && read(() => JSON.parse(source));
  if (
    data &&
    ["auto", "off", "games"].includes(data.mode) &&
    typeof data.library === "boolean" &&
    [1, 2, 3].includes(data.strength) &&
    Array.isArray(data.words) &&
    data.words.length <= MAX_WORDS &&
    data.words.every(validWord)
  ) {
    const { mode, strength, library, words } = data;
    return { mode, strength, library, words };
  }
  return { ...defaults, mode: "off" };
}

// Steam search can be an ordinary text input in a separate window. Read
// metadata on the captured target, never the existing text or selection.
function isSearch(at: Target) {
  if (
    at.target &&
    typeof at.target !== "string" &&
    at.target.tagName !== "INPUT"
  )
    return false;
  const path = read(() => at.instance?.LocationPathName);
  if (path && /(^|\/)search([/?#]|$)/i.test(path)) return true;
  const el = at.target;
  if (!el || typeof el === "string" || el.tagName !== "INPUT") return false;
  if (read(() => (el as HTMLInputElement).type) === "search") return true;
  const attribute = (name: string) => read(() => el.getAttribute(name)) ?? "";
  return (
    attribute("role") === "searchbox" ||
    attribute("enterkeyhint") === "search" ||
    /search|поиск|найти|пошук|знайти/i.test(
      attribute("aria-label") + " " + attribute("placeholder"),
    )
  );
}

function describe(app: App) {
  if (
    app.app_type !== 1 ||
    app.visible_in_game_list === false ||
    !validName(app.display_name)
  )
    return;
  const installed =
    app.local_per_client_data?.installed ??
    read(() => app.GetPerClientData?.("local")?.installed) ??
    false;
  if (!installed && !app.BIsOwned?.()) return;
  const recent =
    app.rt_last_time_played_or_installed || app.rt_last_time_played || 0;
  return { name: app.display_name.trim(), installed, recent };
}

function collect() {
  const store = read(() => window.appStore);
  if (!store) return [];
  const apps =
    read(() => store.allApps) ?? read(() => [...store.m_mapApps.values()]);
  if (!Array.isArray(apps)) return [];
  const choices = [];
  for (const app of apps) {
    const candidate = read(() => describe(app));
    if (candidate) choices.push(candidate);
  }
  choices.sort(
    (a, b) => Number(b.installed) - Number(a.installed) || b.recent - a.recent,
  );
  const names: string[] = [];
  const seen = new Set<string>();
  for (const { name } of choices) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    names.push(name);
    seen.add(key);
    if (names.length === MAX_GAMES) break;
  }
  return names;
}

function current(id?: number) {
  if (!id) return;
  const app =
    read(() => window.appStore?.GetAppOverviewByAppID?.(id)) ??
    read(() => window.appStore?.m_mapApps?.get(id));
  return app && read(() => describe(app)?.name);
}

// One in-memory cache per plugin instance. Nothing is indexed at startup.
// Consult Steam again after a minute or when the signed-in user changes.
export function gameLibrary() {
  let titles: string[] = [];
  let until = 0;
  let owner: unknown;
  return () => {
    const account = read(() => window.App?.m_CurrentUser);
    if (Date.now() >= until || account !== owner) {
      titles = read(collect) ?? [];
      until = Date.now() + (titles.length ? 60000 : 3000);
      owner = account;
    }
    return titles;
  };
}

export function hintsFor(
  settings: HintSettings,
  at: Target,
  library: ReturnType<typeof gameLibrary>,
): HintRequest | undefined {
  if (settings.mode === "off" || typeof at.target === "string") return;
  const search = settings.mode === "games" || isSearch(at);
  if (!search && !at.target && !at.open) return;
  const { words, strength } = settings;
  let games: string[] = [];
  if (settings.library) {
    const active = current(at.app);
    games = search ? library() : [];
    if (active) {
      games = [
        active,
        ...games.filter((name) => name.toLowerCase() !== active.toLowerCase()),
      ].slice(0, MAX_GAMES);
    }
  }
  if (!games.length && !words.length) return;
  return { search, strength, games, words };
}
