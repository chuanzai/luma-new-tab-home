(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.LumaShared = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "luma-new-tab-settings";
  const DEFAULTS = Object.freeze({
    defaultEngine: "baidu",
    historyLimit: 8,
    closedLimit: 6,
    theme: "system"
  });
  const ENGINES = Object.freeze({
    baidu: Object.freeze({
      name: "百度",
      searchUrl: "https://www.baidu.com/s?wd="
    }),
    google: Object.freeze({
      name: "Google",
      searchUrl: "https://www.google.com/search?q="
    }),
    bing: Object.freeze({
      name: "必应",
      searchUrl: "https://www.bing.com/search?q="
    }),
    duckduckgo: Object.freeze({
      name: "DuckDuckGo",
      searchUrl: "https://duckduckgo.com/?q="
    })
  });
  const HISTORY_LIMITS = Object.freeze([6, 8, 12, 16]);
  const CLOSED_LIMITS = Object.freeze([4, 6, 8, 12]);
  const THEMES = Object.freeze(["system", "light", "dark"]);

  function normalizeSettings(input) {
    const source = input && typeof input === "object" ? input : {};
    const historyLimit = Number(source.historyLimit);
    const closedLimit = Number(source.closedLimit);

    return {
      defaultEngine: Object.prototype.hasOwnProperty.call(ENGINES, source.defaultEngine)
        ? source.defaultEngine
        : DEFAULTS.defaultEngine,
      historyLimit: HISTORY_LIMITS.includes(historyLimit)
        ? historyLimit
        : DEFAULTS.historyLimit,
      closedLimit: CLOSED_LIMITS.includes(closedLimit)
        ? closedLimit
        : DEFAULTS.closedLimit,
      theme: THEMES.includes(source.theme) ? source.theme : DEFAULTS.theme
    };
  }

  function isWebUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch (_error) {
      return false;
    }
  }

  function getHostname(value) {
    try {
      return new URL(value).hostname.replace(/^www\./, "") || value;
    } catch (_error) {
      return value || "网页";
    }
  }

  function normalizeSessionRecords(sessions) {
    if (!Array.isArray(sessions)) return [];
    return sessions.flatMap((session) => {
      if (!session || typeof session !== "object") return [];
      const tabs = session.tab
        ? [session.tab]
        : (Array.isArray(session.window?.tabs) ? session.window.tabs : []);
      const sessionId = session.tab?.sessionId || session.window?.sessionId || "";
      const rawTimestamp = Number(session.lastModified) || 0;
      // Chrome sessions uses seconds; accept milliseconds too for test mocks/future changes.
      const timestamp = rawTimestamp > 0 && rawTimestamp < 1000000000000
        ? rawTimestamp * 1000
        : rawTimestamp;

      return tabs
        .filter((tab) => isWebUrl(tab?.url))
        .map((tab) => ({ session, tab, sessionId, timestamp }));
    });
  }

  function getGreeting(date) {
    const hour = (date || new Date()).getHours();
    if (hour < 6) return "夜深了，早点休息";
    if (hour < 11) return "早上好，元气满满";
    if (hour < 14) return "中午好，记得休息一下";
    if (hour < 18) return "下午好，保持好心情";
    return "晚上好，今天也辛苦了";
  }

  function formatRelativeTime(timestamp, now) {
    const current = now || Date.now();
    const time = Number(timestamp);
    if (!Number.isFinite(time) || time <= 0) return "";

    const difference = Math.max(0, current - time);
    if (difference < 60 * 1000) return "刚刚";
    if (difference < 60 * 60 * 1000) {
      return `${Math.floor(difference / (60 * 1000))} 分钟前`;
    }
    if (difference < 24 * 60 * 60 * 1000) {
      return `${Math.floor(difference / (60 * 60 * 1000))} 小时前`;
    }

    const date = new Date(time);
    const currentDate = new Date(current);
    const dayStart = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      currentDate.getDate()
    );
    const recordDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const daysAgo = Math.round((dayStart - recordDayStart) / (24 * 60 * 60 * 1000));
    if (daysAgo === 1) return "昨天";
    if (daysAgo > 1 && daysAgo < 7) return `${daysAgo} 天前`;

    return new Intl.DateTimeFormat("zh-CN", {
      month: "numeric",
      day: "numeric"
    }).format(date);
  }

  function readLocalSettings() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_error) {
      return {};
    }
  }

  function writeLocalSettings(settings) {
    try {
      if (!globalThis.localStorage) return false;
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      return true;
    } catch (_error) {
      return false;
    }
  }

  function getStorageArea() {
    return globalThis.chrome?.storage?.local || null;
  }

  function loadSettings() {
    const area = getStorageArea();
    if (!area) {
      return Promise.resolve(normalizeSettings(readLocalSettings()));
    }

    return new Promise((resolve, reject) => {
      try {
        area.get({ ...DEFAULTS }, (items) => {
          const error = globalThis.chrome?.runtime?.lastError;
          if (error) {
            reject(new Error(error.message || "Unable to read extension settings"));
            return;
          }
          resolve(normalizeSettings(items));
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  function persistSettings(settings) {
    const area = getStorageArea();
    if (!area) {
      if (!writeLocalSettings(settings)) {
        return Promise.reject(new Error("Local storage is unavailable"));
      }
      return Promise.resolve(settings);
    }

    return new Promise((resolve, reject) => {
      try {
        area.set(settings, () => {
          const error = globalThis.chrome?.runtime?.lastError;
          if (error) reject(new Error(error.message || "Unable to save extension settings"));
          else resolve(settings);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  let settingsWriteQueue = Promise.resolve();

  function saveSettings(patch = {}) {
    const changes = { ...patch };
    const operation = settingsWriteQueue.then(async () => {
      const current = await loadSettings();
      const next = normalizeSettings({ ...current, ...changes });
      await persistSettings(next);
      return next;
    });
    // Keep the queue usable after a failed operation without hiding that operation's rejection.
    settingsWriteQueue = operation.catch(() => {});
    return operation;
  }

  return {
    STORAGE_KEY,
    DEFAULTS,
    ENGINES,
    HISTORY_LIMITS,
    CLOSED_LIMITS,
    THEMES,
    normalizeSettings,
    isWebUrl,
    getHostname,
    normalizeSessionRecords,
    getGreeting,
    formatRelativeTime,
    loadSettings,
    saveSettings
  };
});
