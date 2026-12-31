(() => {
  "use strict";

  const Shared = globalThis.LumaShared;
  const Calendar = globalThis.NewTabCalendar;
  const Lunar = globalThis.LunarUtils;
  if (!Shared || !Calendar || !Lunar) return;

  const initialDate = new Date();
  const state = {
    settings: { ...Shared.DEFAULTS },
    viewDate: new Date(initialDate.getFullYear(), initialDate.getMonth(), 1, 12),
    selectedDate: initialDate,
    activity: {
      history: [],
      closed: [],
      openTabs: [],
      historyError: null,
      closedError: null,
      openTabsError: null,
      loading: false,
      loaded: false
    },
    activityRequestId: 0
  };
  const elements = {
    headerDate: document.getElementById("header-date"),
    themeToggle: document.getElementById("theme-toggle"),
    settingsButton: document.getElementById("settings-button"),
    searchForm: document.getElementById("search-form"),
    searchEngine: document.getElementById("search-engine"),
    searchInput: document.getElementById("search-input"),
    calendarMonth: document.getElementById("calendar-month"),
    calendarWeekInfo: document.getElementById("calendar-week-info"),
    calendarGrid: document.getElementById("calendar-grid"),
    calendarPrev: document.getElementById("calendar-prev"),
    calendarNext: document.getElementById("calendar-next"),
    calendarToday: document.getElementById("calendar-today"),
    calendarSelected: document.getElementById("calendar-selected"),
    activityList: document.getElementById("activity-list"),
    activityCount: document.getElementById("activity-count"),
    refreshActivity: document.getElementById("refresh-activity"),
    toast: document.getElementById("toast")
  };
  const fullDateFormatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  });
  const shortDateFormatter = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long"
  });
  let toastTimer;

  function formatDate(date, includeYear = false) {
    return (includeYear ? fullDateFormatter : shortDateFormatter).format(date);
  }

  function formatUrlLabel(value) {
    try {
      const url = new URL(value);
      const hostname = url.hostname.replace(/^www\./, "");
      const path = url.pathname === "/" ? "" : url.pathname;
      return `${hostname}${path}`;
    } catch (_error) {
      return value;
    }
  }

  function hashString(value) {
    let hash = 0;
    for (let index = 0; index < value.length; index += 1) {
      hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
    }
    return hash;
  }

  function makeIcon(id) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `#${id}`);
    svg.append(use);
    return svg;
  }

  function createAvatar(url) {
    const hostname = Shared.getHostname(url);
    const avatar = document.createElement("span");
    avatar.className = `site-avatar avatar-tone-${hashString(hostname) % 6}`;
    avatar.textContent = hostname.charAt(0).toUpperCase() || "W";
    avatar.setAttribute("aria-hidden", "true");
    return avatar;
  }

  function createRecordBody(url, title, timestamp) {
    const fragment = document.createDocumentFragment();
    const copy = document.createElement("div");
    const titleElement = document.createElement("span");
    const urlElement = document.createElement("span");
    const timeElement = document.createElement("span");

    copy.className = "record-copy";
    titleElement.className = "record-title";
    titleElement.textContent = title || Shared.getHostname(url);
    urlElement.className = "record-url";
    urlElement.textContent = formatUrlLabel(url);
    copy.append(titleElement, urlElement);

    timeElement.className = "record-time";
    timeElement.textContent = Shared.formatRelativeTime(timestamp);
    fragment.append(createAvatar(url), copy, timeElement);
    return fragment;
  }

  function createEmptyState(icon, title, description) {
    const empty = document.createElement("div");
    const iconWrap = document.createElement("span");
    const heading = document.createElement("strong");
    const detail = document.createElement("p");

    empty.className = "empty-state";
    iconWrap.className = "empty-icon";
    iconWrap.append(makeIcon(icon));
    heading.textContent = title;
    detail.textContent = description;
    empty.append(iconWrap, heading, detail);
    return empty;
  }

  function setLoading(container, message) {
    const loading = document.createElement("div");
    const spinner = document.createElement("span");
    loading.className = "loading-state";
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");
    loading.append(spinner, document.createTextNode(message));
    container.replaceChildren(loading);
    container.setAttribute("aria-busy", "true");
  }

  function showToast(message) {
    globalThis.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    toastTimer = globalThis.setTimeout(() => {
      elements.toast.classList.remove("show");
    }, 2400);
  }

  function populateEngineSelect(select, selected) {
    const fragment = document.createDocumentFragment();
    Object.entries(Shared.ENGINES).forEach(([value, engine]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = engine.name;
      fragment.append(option);
    });
    select.replaceChildren(fragment);
    select.value = selected;
  }

  function renderHeader() {
    const now = new Date();
    elements.headerDate.textContent = formatDate(now, true);
  }

  function resolvedTheme(theme) {
    if (theme !== "system") return theme;
    return globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme(theme) {
    const resolved = resolvedTheme(theme);
    const isDark = resolved === "dark";
    document.documentElement.dataset.theme = resolved;
    const label = isDark ? "切换为浅色模式" : "切换为深色模式";
    elements.themeToggle.setAttribute("aria-label", label);
    elements.themeToggle.title = label;
  }

  function renderCalendar() {
    const days = Calendar.getCalendarDays(state.viewDate, new Date());
    const selectedKey = Calendar.dateKey(state.selectedDate);
    const fragment = document.createDocumentFragment();

    elements.calendarMonth.textContent = `${state.viewDate.getFullYear()}年${state.viewDate.getMonth() + 1}月`;
    elements.calendarWeekInfo.textContent = `${days.filter((day) => day.inMonth).length} 天 · 周一开头`;

    days.forEach((day) => {
      const dayInfo = Lunar.getDayInfo(day.date);
      const button = document.createElement("button");
      const number = document.createElement("span");
      const lunar = document.createElement("span");
      button.type = "button";
      button.className = "calendar-day";
      button.dataset.date = day.key;
      button.setAttribute("aria-pressed", String(day.key === selectedKey));
      number.className = "calendar-day-number";
      number.textContent = String(day.date.getDate());
      lunar.className = "calendar-day-lunar";
      lunar.textContent = dayInfo.lunar;
      button.append(number, lunar);
      if (dayInfo.holiday) {
        const holiday = document.createElement("span");
        holiday.className = "calendar-day-holiday";
        holiday.textContent = dayInfo.holiday;
        button.classList.add("has-holiday");
        button.append(holiday);
      }
      const ariaParts = [formatDate(day.date, true)];
      if (dayInfo.lunar) ariaParts.push(`农历${dayInfo.lunar}`);
      if (dayInfo.holidays.length) ariaParts.push(dayInfo.holidays.join("、"));
      button.setAttribute("aria-label", ariaParts.join("，"));
      button.title = ariaParts.join("，");
      if (!day.inMonth) button.classList.add("other-month");
      if (day.isToday) {
        button.classList.add("today");
        button.setAttribute("aria-current", "date");
      }
      if (day.key === selectedKey) button.classList.add("selected");
      button.addEventListener("click", () => {
        state.selectedDate = day.date;
        if (!day.inMonth) state.viewDate = Calendar.shiftMonth(day.date, 0);
        renderCalendar();
      });
      fragment.append(button);
    });

    elements.calendarGrid.replaceChildren(fragment);
    const isToday = Calendar.sameDate(state.selectedDate, new Date());
    const selectedInfo = Lunar.getDayInfo(state.selectedDate);
    const selectedText = [
      `${isToday ? "今天 · " : "已选择 "}${formatDate(state.selectedDate)}`,
      selectedInfo.lunar ? `农历${selectedInfo.lunar}` : "",
      selectedInfo.holiday || ""
    ].filter(Boolean).join(" · ");
    elements.calendarSelected.textContent = selectedText;
    elements.calendarSelected.title = selectedText;
  }

  function changeMonth(amount) {
    state.viewDate = Calendar.shiftMonth(state.viewDate, amount);
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === state.viewDate.getFullYear()
      && today.getMonth() === state.viewDate.getMonth();
    state.selectedDate = isCurrentMonth
      ? today
      : new Date(state.viewDate.getFullYear(), state.viewDate.getMonth(), 1, 12);
    renderCalendar();
  }

  function showToday() {
    const today = new Date();
    state.selectedDate = today;
    state.viewDate = new Date(today.getFullYear(), today.getMonth(), 1, 12);
    renderCalendar();
  }

  function openUrl(url) {
    const api = globalThis.chrome;
    if (api?.tabs?.create) {
      api.tabs.create({ url });
    } else {
      globalThis.open(url, "_blank", "noopener");
    }
  }

  function handleSearch(event) {
    event.preventDefault();
    const query = elements.searchInput.value.trim();
    if (!query) {
      elements.searchInput.focus();
      showToast("请输入搜索内容或网址");
      return;
    }

    const engine = Shared.ENGINES[state.settings.defaultEngine] || Shared.ENGINES.baidu;
    const url = Shared.isWebUrl(query) ? query : `${engine.searchUrl}${encodeURIComponent(query)}`;
    openUrl(url);
    elements.searchInput.blur();
  }

  function getUrlKey(value) {
    try {
      const url = new URL(value);
      url.hash = "";
      if (url.pathname === "/" && !url.search) return url.origin;
      return url.href;
    } catch (_error) {
      return value;
    }
  }

  async function fetchHistoryRecords() {
    const api = globalThis.chrome;
    if (!api?.history?.search) throw new Error("History API is unavailable");
    const items = await new Promise((resolve, reject) => {
      api.history.search({
        text: "",
        startTime: 0,
        endTime: Date.now(),
        maxResults: 100
      }, (result) => {
        const error = api.runtime?.lastError;
        if (error) reject(new Error(error.message));
        else resolve(result || []);
      });
    });

    const seen = new Set();
    return items
      .filter((item) => Shared.isWebUrl(item.url))
      .sort((first, second) => (second.lastVisitTime || 0) - (first.lastVisitTime || 0))
      .filter((item) => {
        const key = getUrlKey(item.url);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, state.settings.historyLimit)
      .map((item) => ({
        url: item.url,
        title: item.title,
        timestamp: item.lastVisitTime
      }));
  }

  function fetchOpenTabs() {
    const api = globalThis.chrome;
    if (!api?.tabs?.query) return Promise.resolve([]);
    return new Promise((resolve, reject) => {
      api.tabs.query({}, (tabs) => {
        const error = api.runtime?.lastError;
        if (error) reject(new Error(error.message));
        else resolve(tabs || []);
      });
    });
  }

  async function fetchClosedRecords() {
    const api = globalThis.chrome;
    if (!api?.sessions?.getRecentlyClosed) throw new Error("Sessions API is unavailable");
    const sessions = await new Promise((resolve, reject) => {
      api.sessions.getRecentlyClosed({ maxResults: 25 }, (result) => {
        const error = api.runtime?.lastError;
        if (error) reject(new Error(error.message));
        else resolve(result || []);
      });
    });

    return Shared.normalizeSessionRecords(sessions)
      .sort((first, second) => second.timestamp - first.timestamp)
      .slice(0, state.settings.closedLimit)
      .map((record) => ({
        url: record.tab.url,
        title: record.tab.title,
        timestamp: record.timestamp,
        sessionId: record.sessionId
      }));
  }

  function buildActivityRecords() {
    const historyMap = new Map(
      state.activity.history.map((record) => [getUrlKey(record.url), record])
    );
    const closedMap = new Map();
    state.activity.closed.forEach((record) => {
      const key = getUrlKey(record.url);
      if (!closedMap.has(key)) closedMap.set(key, record);
    });
    const openMap = new Map();
    state.activity.openTabs.forEach((tab) => {
      if (!tab.url || tab.id === undefined) return;
      const key = getUrlKey(tab.url);
      if (!openMap.has(key) || tab.active) openMap.set(key, tab);
    });

    const keys = new Set([...historyMap.keys(), ...closedMap.keys()]);
    return [...keys].map((key) => {
      const historyRecord = historyMap.get(key);
      const closedRecord = closedMap.get(key);
      const openTab = openMap.get(key) || null;
      const source = historyRecord || closedRecord;
      return {
        url: source.url,
        title: historyRecord?.title || closedRecord?.title || source.url,
        timestamp: Math.max(historyRecord?.timestamp || 0, closedRecord?.timestamp || 0),
        openTab,
        closedRecord: openTab ? null : closedRecord || null,
        status: openTab ? "open" : closedRecord ? "closed" : "history"
      };
    }).sort((first, second) => second.timestamp - first.timestamp);
  }

  function createActivityItem(record) {
    const item = document.createElement("div");
    const badge = document.createElement("span");
    const statusText = { open: "已打开", closed: "已关闭", history: "历史" }[record.status];
    const action = record.status === "open"
      ? "聚焦原标签页"
      : record.status === "closed" ? "恢复关闭的标签页" : "在新标签页打开";

    item.className = `record-item activity-item activity-status-${record.status}`;
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.append(createRecordBody(record.url, record.title, record.timestamp));
    badge.className = `record-status status-${record.status}`;
    badge.textContent = statusText;
    item.insertBefore(badge, item.querySelector(".record-time"));
    item.title = `${record.url} · ${action}`;
    item.setAttribute("aria-label", `${record.title}，${statusText}，${action}`);

    const activate = () => handleActivityClick(record);
    item.addEventListener("click", activate);
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
    return item;
  }

  function focusOpenTab(tab) {
    const api = globalThis.chrome;
    if (!api?.tabs?.update || tab.id === undefined) {
      openUrl(tab.url);
      return;
    }

    api.tabs.update(tab.id, { active: true }, () => {
      const error = api.runtime?.lastError;
      if (error) {
        openUrl(tab.url);
        showToast("无法聚焦原标签页，已新开标签页");
        return;
      }
      if (api.windows?.update && tab.windowId !== undefined) {
        api.windows.update(tab.windowId, { focused: true }, () => {
          void api.runtime?.lastError;
        });
      }
    });
  }

  function handleActivityClick(record) {
    if (record.openTab) {
      focusOpenTab(record.openTab);
    } else if (record.closedRecord) {
      restoreSession(record.closedRecord.sessionId, null, record.url);
    } else {
      openUrl(record.url);
    }
  }

  function createActivityWarning(message) {
    const warning = document.createElement("div");
    const text = document.createElement("span");
    const retry = document.createElement("button");
    warning.className = "activity-warning";
    text.textContent = message;
    retry.className = "text-button";
    retry.type = "button";
    retry.textContent = "重试";
    retry.addEventListener("click", loadActivity);
    warning.append(text, retry);
    return warning;
  }

  function createActivityErrorState() {
    const empty = createEmptyState(
      "icon-history",
      "最近记录暂时不可用",
      "请按下面的步骤检查，或直接重试："
    );
    const retry = document.createElement("button");
    const steps = document.createElement("ol");
    retry.className = "text-button error-retry";
    retry.type = "button";
    retry.textContent = "立即重试";
    retry.addEventListener("click", loadActivity);
    steps.className = "error-steps";
    const messages = state.activity.historyError ? [
      "先点击“立即重试”或右上角刷新按钮。",
      "打开 chrome://history，确认 Chrome 本身有浏览记录；隐身窗口可能没有记录。",
      "打开 chrome://extensions，找到 Luma 的“详情”，确认插件已启用，并查看“查看浏览记录”权限。",
      "如果未授权或被浏览器策略禁用，可移除插件后重新加载 new-tab-home 目录并重新同意权限；企业或学校设备可联系管理员。"
    ] : [
      "先点击“立即重试”或右上角刷新按钮。",
      "打开 chrome://extensions，找到 Luma 的“详情”，检查插件状态和会话权限。",
      "如果会话功能被浏览器策略禁用，可重新加载插件或联系管理员。"
    ];
    if (state.activity.openTabsError) messages.push("无法检查已打开标签页时，点击记录会直接按网址打开或恢复。");
    messages.forEach((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      steps.append(item);
    });
    empty.append(retry, steps);
    return empty;
  }

  function renderActivity() {
    const activity = state.activity;
    const records = buildActivityRecords();
    const visibleRecords = records.slice(0, state.settings.historyLimit + state.settings.closedLimit);
    elements.activityCount.textContent = String(visibleRecords.length);
    elements.activityList.setAttribute("aria-busy", String(activity.loading));
    elements.refreshActivity.disabled = activity.loading;

    if (!visibleRecords.length) {
      if (activity.loading) {
        setLoading(elements.activityList, "正在读取最近记录…");
      } else if (activity.historyError || activity.closedError || activity.openTabsError) {
        elements.activityList.replaceChildren(createActivityErrorState());
      } else {
        elements.activityList.replaceChildren(createEmptyState(
          "icon-history",
          "还没有最近记录",
          "访问网页或关闭标签页后，这里会出现记录。"
        ));
      }
      return;
    }

    const fragment = document.createDocumentFragment();
    if (activity.historyError) fragment.append(createActivityWarning("最近访问暂时不可用"));
    if (activity.closedError) fragment.append(createActivityWarning("最近关闭暂时不可用"));
    if (activity.openTabsError) fragment.append(createActivityWarning("无法检查已打开标签页"));
    visibleRecords.forEach((record) => fragment.append(createActivityItem(record)));
    elements.activityList.replaceChildren(fragment);
  }

  async function loadActivity() {
    const requestId = ++state.activityRequestId;
    const activity = state.activity;
    activity.loading = true;
    activity.historyError = null;
    activity.closedError = null;
    activity.openTabsError = null;
    renderActivity();

    const [historyResult, closedResult, tabsResult] = await Promise.allSettled([
      fetchHistoryRecords(),
      fetchClosedRecords(),
      fetchOpenTabs()
    ]);
    if (requestId !== state.activityRequestId) return;

    activity.history = historyResult.status === "fulfilled" ? historyResult.value : [];
    activity.closed = closedResult.status === "fulfilled" ? closedResult.value : [];
    activity.openTabs = tabsResult.status === "fulfilled" ? tabsResult.value : [];
    activity.historyError = historyResult.status === "rejected" ? historyResult.reason : null;
    activity.closedError = closedResult.status === "rejected" ? closedResult.reason : null;
    activity.openTabsError = tabsResult.status === "rejected" ? tabsResult.reason : null;
    activity.loading = false;
    activity.loaded = true;
    renderActivity();
  }

  function restoreSession(sessionId, button, fallbackUrl) {
    const api = globalThis.chrome;
    const handleFailure = () => {
      if (fallbackUrl) {
        openUrl(fallbackUrl);
        showToast("会话已失效，已按网址重新打开");
      } else {
        showToast("该会话已无法恢复");
        loadActivity();
      }
    };

    if (!sessionId || !api?.sessions?.restore) {
      handleFailure();
      return;
    }

    if (button) button.disabled = true;
    try {
      api.sessions.restore(sessionId, () => {
        const error = api.runtime?.lastError;
        if (button) button.disabled = false;
        if (error) handleFailure();
        else showToast("已恢复标签页");
      });
    } catch (_error) {
      if (button) button.disabled = false;
      handleFailure();
    }
  }

  function openSettings() {
    const api = globalThis.chrome;
    if (api?.runtime?.openOptionsPage) {
      api.runtime.openOptionsPage();
    } else if (api?.tabs?.create && api?.runtime?.getURL) {
      api.tabs.create({ url: api.runtime.getURL("options.html") });
    } else {
      globalThis.open("options.html", "_blank", "noopener");
    }
  }

  function persistSetting(patch, successMessage = "") {
    Shared.saveSettings(patch)
      .then((settings) => {
        state.settings = settings;
        if (successMessage) showToast(successMessage);
      })
      .catch(() => {
        showToast("设置保存失败，请重试");
        Shared.loadSettings()
          .then((settings) => {
            state.settings = settings;
            elements.searchEngine.value = settings.defaultEngine;
            applyTheme(settings.theme);
          })
          .catch(() => {});
      });
  }

  function bindEvents() {
    elements.searchForm.addEventListener("submit", handleSearch);
    elements.searchEngine.addEventListener("change", () => {
      const defaultEngine = elements.searchEngine.value;
      state.settings = { ...state.settings, defaultEngine };
      persistSetting({ defaultEngine });
    });
    elements.themeToggle.addEventListener("click", () => {
      const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      state.settings = { ...state.settings, theme };
      applyTheme(theme);
      persistSetting({ theme }, theme === "dark" ? "已切换深色模式" : "已切换浅色模式");
    });
    elements.settingsButton.addEventListener("click", openSettings);
    elements.calendarPrev.addEventListener("click", () => changeMonth(-1));
    elements.calendarNext.addEventListener("click", () => changeMonth(1));
    elements.calendarToday.addEventListener("click", showToday);
    elements.refreshActivity.addEventListener("click", loadActivity);

    const colorScheme = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
    if (colorScheme) {
      const handleChange = () => {
        if (state.settings.theme === "system") applyTheme("system");
      };
      if (colorScheme.addEventListener) colorScheme.addEventListener("change", handleChange);
      else colorScheme.addListener(handleChange);
    }

    globalThis.chrome?.storage?.onChanged?.addListener((_changes, area) => {
      if (area !== "local") return;
      Shared.loadSettings().then((settings) => {
        const previous = state.settings;
        state.settings = settings;
        elements.searchEngine.value = settings.defaultEngine;
        applyTheme(settings.theme);
        if (previous.historyLimit !== settings.historyLimit || previous.closedLimit !== settings.closedLimit) {
          loadActivity();
        }
      }).catch(() => showToast("无法读取最新设置"));
    });

    globalThis.chrome?.sessions?.onChanged?.addListener(() => {
      if (elements.activityList.getAttribute("aria-busy") !== "true") loadActivity();
    });

    globalThis.chrome?.history?.onVisited?.addListener(() => {
      if (elements.activityList.getAttribute("aria-busy") !== "true") loadActivity();
    });
  }

  function init() {
    populateEngineSelect(elements.searchEngine, state.settings.defaultEngine);
    bindEvents();
    renderHeader();
    renderCalendar();
    applyTheme(state.settings.theme);

    Shared.loadSettings()
      .catch(() => ({ ...Shared.DEFAULTS }))
      .then((settings) => {
        state.settings = settings;
        elements.searchEngine.value = settings.defaultEngine;
        applyTheme(settings.theme);
        loadActivity();
      });
  }

  init();
})();
