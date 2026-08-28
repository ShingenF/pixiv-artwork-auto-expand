"use strict";

const { DEFAULT_SETTINGS } = globalThis.PixivLightweightHelper;

const controls = {
  autoExpand: document.querySelector("#auto-expand"),
  openThumbnailsInNewTabs: document.querySelector("#open-thumbnails"),
};
const status = document.querySelector("#status");
let statusTimer;

function showSaved() {
  status.textContent = "已保存 / Saved";
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    status.textContent = "";
  }, 1_500);
}

chrome.storage.local.get(DEFAULT_SETTINGS, (settings) => {
  for (const [key, control] of Object.entries(controls)) {
    control.checked = settings[key] !== false;
    control.addEventListener("change", () => {
      chrome.storage.local.set({ [key]: control.checked }, showSaved);
    });
  }
});
