"use strict";

const settingsApi = Object.freeze({
  DEFAULT_SETTINGS: Object.freeze({
    autoExpand: true,
    openThumbnailsInNewTabs: true,
  }),
});

globalThis.PixivLightweightHelper = settingsApi;

if (typeof module !== "undefined") {
  module.exports = settingsApi;
}
