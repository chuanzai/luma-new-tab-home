const test = require("node:test");
const assert = require("node:assert/strict");
const Shared = require("../shared.js");

function mockChrome(t, value) {
  const original = globalThis.chrome;
  globalThis.chrome = value;
  t.after(() => {
    if (original === undefined) delete globalThis.chrome;
    else globalThis.chrome = original;
  });
}

test("settings are normalized to safe defaults", () => {
  assert.deepEqual(Shared.normalizeSettings({}), Shared.DEFAULTS);
  assert.deepEqual(Shared.normalizeSettings({
    defaultEngine: "not-an-engine",
    historyLimit: 999,
    closedLimit: -1,
    theme: "unknown"
  }), Shared.DEFAULTS);
  assert.deepEqual(Shared.normalizeSettings({
    defaultEngine: "google",
    historyLimit: 12,
    closedLimit: 8,
    theme: "dark"
  }), {
    defaultEngine: "google",
    historyLimit: 12,
    closedLimit: 8,
    theme: "dark"
  });
});

test("only web URLs are accepted for records and direct navigation", () => {
  assert.equal(Shared.isWebUrl("https://example.com/path"), true);
  assert.equal(Shared.isWebUrl("http://localhost:3000"), true);
  assert.equal(Shared.isWebUrl("chrome://history"), false);
  assert.equal(Shared.isWebUrl("chrome-extension://abc/page.html"), false);
  assert.equal(Shared.isWebUrl("file:///tmp/example"), false);
  assert.equal(Shared.isWebUrl("javascript:alert(1)"), false);
  assert.equal(Shared.isWebUrl("not a url"), false);
});

test("hostname labels are readable", () => {
  assert.equal(Shared.getHostname("https://www.github.com/example"), "github.com");
  assert.equal(Shared.getHostname("not a url"), "not a url");
});

test("normalizes tab and window session records", () => {
  const records = Shared.normalizeSessionRecords([
    {
      lastModified: 1700000000,
      tab: { url: "https://example.com", title: "Tab", sessionId: "tab-1" }
    },
    {
      lastModified: 1700000001000,
      window: {
        sessionId: "window-1",
        tabs: [
          { url: "https://example.org", title: "Window tab" },
          { url: "chrome://settings", title: "Internal" }
        ]
      }
    }
  ]);

  assert.equal(records.length, 2);
  assert.equal(records[0].sessionId, "tab-1");
  assert.equal(records[0].timestamp, 1700000000000);
  assert.equal(records[1].sessionId, "window-1");
  assert.equal(records[1].timestamp, 1700000001000);
  assert.equal(records[1].tab.url, "https://example.org");
  assert.deepEqual(Shared.normalizeSessionRecords(null), []);
});

test("relative time and greetings have useful Chinese labels", () => {
  const now = new Date(2026, 0, 15, 12).getTime();
  assert.equal(Shared.formatRelativeTime(now - 30 * 1000, now), "刚刚");
  assert.equal(Shared.formatRelativeTime(now - 5 * 60 * 1000, now), "5 分钟前");
  assert.equal(Shared.formatRelativeTime(now - 2 * 60 * 60 * 1000, now), "2 小时前");
  assert.equal(Shared.formatRelativeTime(new Date(2026, 0, 14, 12).getTime(), now), "昨天");
  assert.equal(Shared.getGreeting(new Date(2026, 0, 15, 9)), "早上好，元气满满");
  assert.equal(Shared.getGreeting(new Date(2026, 0, 15, 20)), "晚上好，今天也辛苦了");
});

test("settings writes are serialized and preserve concurrent fields", async (t) => {
  let stored = { ...Shared.DEFAULTS };
  let activeWrites = 0;
  let maxActiveWrites = 0;
  mockChrome(t, {
    runtime: {},
    storage: {
      local: {
        get(defaults, callback) {
          setTimeout(() => callback({ ...defaults, ...stored }), 2);
        },
        set(next, callback) {
          activeWrites += 1;
          maxActiveWrites = Math.max(maxActiveWrites, activeWrites);
          setTimeout(() => {
            stored = { ...next };
            activeWrites -= 1;
            callback();
          }, 8);
        }
      }
    }
  });

  const engineUpdate = Shared.saveSettings({ defaultEngine: "google" });
  const themeUpdate = Shared.saveSettings({ theme: "dark" });
  const [, latestSettings] = await Promise.all([engineUpdate, themeUpdate]);

  assert.equal(maxActiveWrites, 1);
  assert.equal(stored.defaultEngine, "google");
  assert.equal(stored.theme, "dark");
  assert.equal(latestSettings.defaultEngine, "google");
  assert.equal(latestSettings.theme, "dark");
});

test("Chrome storage write failures reject instead of reporting success", async (t) => {
  mockChrome(t, {
    runtime: { lastError: null },
    storage: {
      local: {
        get(defaults, callback) {
          callback({ ...defaults });
        },
        set(_next, callback) {
          globalThis.chrome.runtime.lastError = { message: "storage quota exceeded" };
          callback();
          globalThis.chrome.runtime.lastError = null;
        }
      }
    }
  });

  await assert.rejects(Shared.saveSettings({ theme: "dark" }), /storage quota exceeded/);
});

test("Chrome storage read failures reject instead of silently using fallback data", async (t) => {
  mockChrome(t, {
    runtime: { lastError: null },
    storage: {
      local: {
        get(_defaults, callback) {
          globalThis.chrome.runtime.lastError = { message: "storage read failed" };
          callback();
          globalThis.chrome.runtime.lastError = null;
        }
      }
    }
  });

  await assert.rejects(Shared.loadSettings(), /storage read failed/);
});
