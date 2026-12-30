// Exercise the published bundle's controller → Steam context → RPC path.
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";

let press,
  config,
  calls = [],
  libraryReads = 0;
const field = {
  tagName: "INPUT",
  type: "search",
  getAttribute(k) {
    return this[k];
  },
  get value() {
    throw new Error("Never inspect field contents for hints");
  },
};
const instance = { MainRunningAppID: 0, LocationPathName: "/" };
const api = {
  _version: 3,
  callable:
    (method) =>
    async (...args) => {
      calls.push([method, ...args]);
      return method === "finish" ? { error: "silent" } : "ok";
    },
  toaster: { toast() {} },
};
const game = (appid, display_name, installed, played, extra = {}) => ({
  appid,
  display_name,
  app_type: 1,
  local_per_client_data: { installed },
  rt_last_time_played: played,
  BIsOwned: () => true,
  ...extra,
});
const apps = [
  game(11, "Hidden", true, 600, { visible_in_game_list: false }),
  game(1, "Portal 2", false, 1),
  game(2, "The Witcher® 3: Wild Hunt", true, 12),
  game(3, "Elden Ring", true, 32),
  game(4, "DLC", true, 80, { app_type: 32 }),
  game(5, "Not owned", false, 100, { BIsOwned: () => false }),
  game(6, "ELDEN RING", true, 1),
  game(7, "Bad name\n", true, 70),
  game(8, "Hidden utility", true, 80, { app_type: 4 }),
  game(9, "Recent game", false, 50),
  game(10, "Unavailable", false, 90, {
    BIsOwned() {
      throw Error();
    },
  }),
];
const store = {
  get allApps() {
    libraryReads++;
    return apps;
  },
  GetAppOverviewByAppID(id) {
    return apps.find((a) => a.appid === id);
  },
};
Object.assign(globalThis, {
  window: globalThis,
  document: { activeElement: field },
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => api,
  },
  SteamClient: {
    Input: {
      RegisterForControllerInputMessages(fn) {
        press = fn;
        return { unregister() {} };
      },
    },
  },
  SteamUIStore: { GetFocusedWindowInstance: () => instance },
  SP_JSX: { jsx() {}, jsxs() {} },
  DFL: { staticClasses: {} },
  localStorage: {
    getItem: (k) =>
      k.endsWith("lang") ? "ru" : k.endsWith("hints") ? (config ?? null) : null,
  },
  appStore: store,
});
const plugin = (await import("../dist/index.js")).default;
async function request(pref, change = () => {}) {
  config =
    pref == null || typeof pref === "string" ? pref : JSON.stringify(pref);
  calls = [];
  const mounted = plugin();
  press(3, 45, true);
  change();
  press(3, 45, false);
  await tick();
  const result = calls.find(([name]) => name === "finish");
  assert.equal(result[1], "ru");
  mounted.onDismount();
  return result[2];
}
assert.deepEqual(await request(), {
  strength: 2,
  search: true,
  games: [
    "Elden Ring",
    "The Witcher® 3: Wild Hunt",
    "Recent game",
    "Portal 2",
  ],
  words: [],
});
const prefs = {
  mode: "auto",
  library: true,
  strength: 3,
  words: ["Decky = деки"],
};
const reads = libraryReads;
assert.equal(await request({ ...prefs, mode: "off" }), undefined);
assert.equal(await request("{bad data"), undefined);
assert.equal(
  await request({ ...prefs, words: Array(34).fill("overflow") }),
  undefined,
);
assert.deepEqual(await request({ ...prefs, library: false }), {
  strength: 3,
  search: true,
  games: [],
  words: prefs.words,
});
assert.equal(libraryReads, reads);
field.type = "text";
instance.MainRunningAppID = 1;
assert.deepEqual(await request(prefs), {
  strength: 3,
  search: false,
  games: ["Portal 2"],
  words: prefs.words,
});
assert.equal(libraryReads, reads);
field.placeholder = "Поиск в библиотеке";
const atPress = await request(prefs, () => {
  field.placeholder = "";
});
assert.equal(atPress.search, true);
assert.equal(atPress.games[0], "Portal 2");
instance.LocationPathName = "/search/tab/0";
assert.equal((await request(prefs)).search, true);
field.tagName = "TEXTAREA";
field.type = "textarea";
assert.equal((await request(prefs)).search, false);
field.tagName = "INPUT";
field.type = "text";
instance.LocationPathName = "/";
assert.equal((await request({ ...prefs, mode: "games" })).search, true);
field.type = "password";
assert.equal(await request({ ...prefs, mode: "games" }), undefined);
field.type = "search";
instance.MainRunningAppID = 0;
window.appStore = {
  get allApps() {
    throw Error("not ready");
  },
};
assert.deepEqual((await request(prefs)).words, prefs.words);
assert.equal(await request(), undefined);
window.appStore = { m_mapApps: new Map(apps.map((a) => [a.appid, a])) };
assert.equal((await request()).games.length, 4);
window.appStore = {
  allApps: Array.from({ length: 234 }, (_, i) =>
    game(i + 1, "Game " + i, true, i),
  ),
};
const many = await request();
assert.equal(many.games.length, 96);
assert.equal(many.games[0], "Game 233");
document.activeElement = null;
assert.equal(await request(prefs), undefined);
assert.equal((await request({ ...prefs, mode: "games" })).search, true);
console.log(
  "Search, chat, source limits, privacy, missing Steam APIs and opt-out passed",
);
