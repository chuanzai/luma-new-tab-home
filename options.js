(() => {
  "use strict";

  const Shared = globalThis.LumaShared;
  if (!Shared) return;

  const form = document.getElementById("settings-form");
  const engineSelect = document.getElementById("default-engine");
  const historySelect = document.getElementById("history-limit");
  const closedSelect = document.getElementById("closed-limit");
  const themeSelect = document.getElementById("theme");
  const saveButton = document.getElementById("save-settings");
  const resetButton = document.getElementById("reset-settings");
  const status = document.getElementById("settings-status");

  function addOptions(select, entries) {
    const fragment = document.createDocumentFragment();
    entries.forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = label;
      fragment.append(option);
    });
    select.replaceChildren(fragment);
  }

  function fillForm(settings) {
    engineSelect.value = settings.defaultEngine;
    historySelect.value = String(settings.historyLimit);
    closedSelect.value = String(settings.closedLimit);
    themeSelect.value = settings.theme;
    applyTheme(settings.theme);
  }

  function applyTheme(theme) {
    const resolved = theme === "system"
      ? (globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : theme;
    document.documentElement.dataset.theme = resolved;
  }

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("error", isError);
  }

  function setBusy(busy) {
    saveButton.disabled = busy;
    resetButton.disabled = busy;
  }

  addOptions(engineSelect, Object.entries(Shared.ENGINES).map(([value, engine]) => [value, engine.name]));
  addOptions(historySelect, Shared.HISTORY_LIMITS.map((limit) => [limit, `${limit} 条`]));
  addOptions(closedSelect, Shared.CLOSED_LIMITS.map((limit) => [limit, `${limit} 个`]));
  themeSelect.addEventListener("change", () => applyTheme(themeSelect.value));

  const colorScheme = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
  if (colorScheme) {
    const handleChange = () => {
      if (themeSelect.value === "system") applyTheme("system");
    };
    if (colorScheme.addEventListener) colorScheme.addEventListener("change", handleChange);
    else colorScheme.addListener(handleChange);
  }

  Shared.loadSettings()
    .then(fillForm)
    .catch(() => {
      fillForm(Shared.DEFAULTS);
      setStatus("无法读取已保存设置，已显示默认值", true);
    });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setBusy(true);
    setStatus("正在保存…");
    try {
      const settings = await Shared.saveSettings({
        defaultEngine: engineSelect.value,
        historyLimit: Number(historySelect.value),
        closedLimit: Number(closedSelect.value),
        theme: themeSelect.value
      });
      fillForm(settings);
      setStatus("已保存，下次打开新标签页即可生效");
    } catch (_error) {
      setStatus("保存失败，请稍后重试", true);
    } finally {
      setBusy(false);
    }
  });

  resetButton.addEventListener("click", async () => {
    setBusy(true);
    setStatus("正在恢复默认设置…");
    try {
      const settings = await Shared.saveSettings(Shared.DEFAULTS);
      fillForm(settings);
      setStatus("已恢复默认设置");
    } catch (_error) {
      setStatus("恢复失败，请稍后重试", true);
    } finally {
      setBusy(false);
    }
  });
})();
