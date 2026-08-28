"use strict";

require("../settings.js");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  BUTTON_CANDIDATE_SELECTOR,
  DEFAULT_SETTINGS,
  THUMBNAIL_LINK_SELECTOR,
  createController,
  createExtensionRuntime,
  createThumbnailNavigationController,
  findExpansionComponent,
  getArtworkId,
} = require("../content.js");

const ARTWORK_A = "123456789";
const ARTWORK_B = "987654321";

function fakeRoot({
  artworkId,
  preCaptionButtons = [],
  captionButtons = [],
  hasContainer = true,
}) {
  const precedingSibling = {
    matches() {
      return false;
    },
    querySelectorAll(selector) {
      assert.equal(selector, BUTTON_CANDIDATE_SELECTOR);
      return preCaptionButtons;
    },
    previousElementSibling: null,
  };
  const artworkContainer = {};
  const figcaption = {
    contains(candidate) {
      return candidate === workContent || captionButtons.includes(candidate);
    },
    parentElement: artworkContainer,
    previousElementSibling: precedingSibling,
    querySelectorAll(selector) {
      assert.equal(selector, BUTTON_CANDIDATE_SELECTOR);
      return captionButtons;
    },
  };
  const workContent = {
    closest(selector) {
      assert.equal(selector, "figcaption");
      return hasContainer ? figcaption : null;
    },
  };

  return {
    querySelector(selector) {
      return selector.includes(`illust/${artworkId}`) ? workContent : null;
    },
  };
}

function fakeExpansionComponent(overrides = {}) {
  return {
    tagName: "BUTTON",
    type: "button",
    className: "sc-anonymous-target-0",
    children: [
      { tagName: "DIV", children: [] },
      { tagName: "DIV", children: [] },
    ],
    querySelector(selector) {
      assert.equal(selector, "svg, img, pixiv-icon");
      return null;
    },
    ...overrides,
  };
}

function anonymousArtworkFixture({ artworkId, targetClass, spacerCount }) {
  const target = fakeExpansionComponent({ className: targetClass });
  const toolbarButton = {
    tagName: "BUTTON",
    type: "button",
    children: [
      {
        tagName: "DIV",
        children: [{ tagName: "SVG", children: [] }],
      },
      { tagName: "DIV", children: [] },
    ],
    querySelector(selector) {
      assert.equal(selector, "svg, img, pixiv-icon");
      return {};
    },
  };
  const controls = {
    matches() {
      return false;
    },
    querySelectorAll(selector) {
      assert.equal(selector, 'button[type="button"]');
      return [toolbarButton, target];
    },
    previousElementSibling: null,
  };

  let nearestSibling = controls;
  for (let index = 0; index < spacerCount; index += 1) {
    nearestSibling = {
      matches() {
        return false;
      },
      querySelectorAll(selector) {
        assert.equal(selector, 'button[type="button"]');
        return [];
      },
      previousElementSibling: nearestSibling,
    };
  }

  const artworkContainer = {
    querySelectorAll() {
      assert.fail("candidate scan must stay inside preceding siblings");
    },
  };
  const figcaption = {
    closest(selector) {
      assert.equal(selector, "figure");
      return artworkContainer;
    },
    contains() {
      return false;
    },
    parentElement: artworkContainer,
    previousElementSibling: nearestSibling,
  };
  const workContent = {
    closest(selector) {
      assert.equal(selector, "figcaption");
      return figcaption;
    },
  };

  return {
    root: {
      querySelector(selector) {
        return selector.includes(`illust/${artworkId}`) ? workContent : null;
      },
    },
    target,
  };
}

test("recognizes only exact Pixiv artwork paths", () => {
  assert.equal(getArtworkId(`/artworks/${ARTWORK_A}`), ARTWORK_A);
  assert.equal(getArtworkId(`/en/artworks/${ARTWORK_B}/`), ARTWORK_B);
  assert.equal(getArtworkId(`/zh-cn/artworks/${ARTWORK_B}`), ARTWORK_B);
  assert.equal(getArtworkId("/users/123/artworks"), null);
  assert.equal(getArtworkId("/artworks/not-a-number"), null);
});

test("selects the unique pre-caption target without reading its label", () => {
  const component = fakeExpansionComponent();
  assert.equal(
    findExpansionComponent(
      fakeRoot({ artworkId: ARTWORK_A, preCaptionButtons: [component] }),
      ARTWORK_A,
    ),
    component,
  );
});

test("matches the anonymous collection-page structure across an old class hash", () => {
  const fixture = anonymousArtworkFixture({
    artworkId: ARTWORK_A,
    targetClass: "sc-historical-target-0",
    spacerCount: 0,
  });
  assert.equal(
    findExpansionComponent(fixture.root, ARTWORK_A),
    fixture.target,
  );
});

test("matches the anonymous manga-page structure across a current class hash", () => {
  const fixture = anonymousArtworkFixture({
    artworkId: ARTWORK_B,
    targetClass: "sc-current-target-0",
    spacerCount: 1,
  });
  assert.equal(
    findExpansionComponent(fixture.root, ARTWORK_B),
    fixture.target,
  );
});

test("fails closed when a same-shaped button is outside pre-caption controls", () => {
  const unverifiedComponent = fakeExpansionComponent({
    className: "sc-unverified-hash-0",
  });
  assert.equal(
    findExpansionComponent(
      fakeRoot({
        artworkId: ARTWORK_A,
        captionButtons: [unverifiedComponent],
      }),
      ARTWORK_A,
    ),
    null,
  );
});

test("does not scan past the nearest button-bearing controls sibling", () => {
  const earlierSameShapedButton = fakeExpansionComponent();
  const earlierSibling = {
    matches() {
      return false;
    },
    querySelectorAll(selector) {
      assert.equal(selector, BUTTON_CANDIDATE_SELECTOR);
      return [earlierSameShapedButton];
    },
    previousElementSibling: null,
  };
  const nearestControls = {
    matches() {
      return false;
    },
    querySelectorAll(selector) {
      assert.equal(selector, BUTTON_CANDIDATE_SELECTOR);
      return [
        {
          tagName: "BUTTON",
          type: "button",
          children: [{ tagName: "SVG", children: [] }],
          querySelector() {
            return {};
          },
        },
      ];
    },
    previousElementSibling: earlierSibling,
  };
  const figcaption = {
    parentElement: {},
    previousElementSibling: nearestControls,
  };
  const workContent = {
    closest(selector) {
      assert.equal(selector, "figcaption");
      return figcaption;
    },
  };

  assert.equal(
    findExpansionComponent(
      { querySelector: () => workContent },
      ARTWORK_A,
    ),
    null,
  );
});

test("does not guess when more than one structural candidate is present", () => {
  const componentA = fakeExpansionComponent();
  const componentB = fakeExpansionComponent();
  assert.equal(
    findExpansionComponent(
      fakeRoot({
        artworkId: ARTWORK_A,
        preCaptionButtons: [componentA, componentB],
      }),
      ARTWORK_A,
    ),
    null,
  );
});

test("does not guess when the identified component is absent", () => {
  assert.equal(
    findExpansionComponent(
      fakeRoot({ artworkId: ARTWORK_B }),
      ARTWORK_B,
    ),
    null,
  );
});

test("scopes the component lookup to the current artwork container", () => {
  assert.equal(
    findExpansionComponent(
      fakeRoot({
        artworkId: ARTWORK_A,
        preCaptionButtons: [{}],
        hasContainer: false,
      }),
      ARTWORK_A,
    ),
    null,
  );
});

test("clicks once and immediately disconnects the observer", () => {
  let clicks = 0;
  const component = fakeExpansionComponent({
    click() {
      clicks += 1;
    },
    getAttribute() {
      return null;
    },
  });
  const root = fakeRoot({
    artworkId: ARTWORK_A,
    preCaptionButtons: [component],
  });
  root.documentElement = {};

  const observers = [];
  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.disconnected = false;
      observers.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
  }

  const listeners = new Map();
  const navigation = {
    addEventListener(type, callback) {
      listeners.set(type, callback);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  const windowListeners = new Map();
  const windowRef = {
    location: {
      pathname: `/artworks/${ARTWORK_A}`,
    },
    navigation,
    addEventListener(type, callback) {
      windowListeners.set(type, callback);
    },
    removeEventListener(type) {
      windowListeners.delete(type);
    },
  };
  let nextTimer = 0;
  const liveTimers = new Set();

  const controller = createController({
    windowRef,
    documentRef: root,
    MutationObserverRef: FakeMutationObserver,
    setTimeoutRef() {
      nextTimer += 1;
      liveTimers.add(nextTimer);
      return nextTimer;
    },
    clearTimeoutRef(timer) {
      liveTimers.delete(timer);
    },
  });

  assert.equal(clicks, 1);
  assert.equal(observers.length, 1);
  assert.equal(observers[0].disconnected, true);
  assert.equal(liveTimers.size, 0);

  listeners.get("currententrychange")();
  assert.equal(clicks, 1);
  assert.equal(observers.length, 1);

  controller.dispose();
  assert.equal(listeners.size, 0);
  assert.equal(windowListeners.size, 0);
});

test("ignores an earlier same-shaped decoy and waits for the target", () => {
  let decoyClicks = 0;
  const preCaptionButtons = [];
  const captionButtons = [
    fakeExpansionComponent({
      click() {
        decoyClicks += 1;
      },
    }),
  ];
  let clicks = 0;
  const root = fakeRoot({
    artworkId: ARTWORK_B,
    preCaptionButtons,
    captionButtons,
  });
  root.documentElement = {};

  let observer;
  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.disconnected = false;
      observer = this;
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
  }

  const listeners = new Map();
  const controller = createController({
    windowRef: {
      location: {
        pathname: `/artworks/${ARTWORK_B}`,
      },
      navigation: {
        addEventListener(type, callback) {
          listeners.set(type, callback);
        },
        removeEventListener(type) {
          listeners.delete(type);
        },
      },
      addEventListener() {},
      removeEventListener() {},
    },
    documentRef: root,
    MutationObserverRef: FakeMutationObserver,
    setTimeoutRef() {
      return 1;
    },
    clearTimeoutRef() {},
  });

  assert.equal(observer.disconnected, false);
  assert.equal(decoyClicks, 0);
  preCaptionButtons.push(fakeExpansionComponent({
    click() {
      clicks += 1;
    },
    getAttribute() {
      return null;
    },
  }));
  observer.callback();

  assert.equal(clicks, 1);
  assert.equal(decoyClicks, 0);
  assert.equal(observer.disconnected, true);
  controller.dispose();
});

test("manifest has no persistent background process and only local settings permission", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"),
  );
  assert.equal(manifest.manifest_version, 3);
  assert.equal("background" in manifest, false);
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.content_scripts[0].js, [
    "settings.js",
    "content.js",
  ]);
  assert.deepEqual(manifest.content_scripts[0].matches, [
    "https://www.pixiv.net/*",
  ]);
  assert.equal(manifest.options_ui.page, "options.html");
  assert.equal(manifest.options_ui.open_in_tab, true);
});

test("quick-release contains only synchronized runtime files", () => {
  const projectRoot = path.join(__dirname, "..");
  const releaseRoot = path.join(projectRoot, "quick-release");
  assert.deepEqual(fs.readdirSync(releaseRoot).sort(), [
    "content.js",
    "manifest.json",
    "options.css",
    "options.html",
    "options.js",
    "settings.js",
  ]);
  for (const fileName of [
    "content.js",
    "manifest.json",
    "options.css",
    "options.html",
    "options.js",
    "settings.js",
  ]) {
    assert.equal(
      fs.readFileSync(path.join(releaseRoot, fileName), "utf8"),
      fs.readFileSync(path.join(projectRoot, fileName), "utf8"),
    );
  }
});

test("both features default to enabled", () => {
  assert.deepEqual(DEFAULT_SETTINGS, {
    autoExpand: true,
    openThumbnailsInNewTabs: true,
  });
});

test("opens only a standard Pixiv thumbnail click in a new tab", () => {
  const listeners = new Map();
  const documentRef = {
    addEventListener(type, listener, capture) {
      assert.equal(type, "click");
      assert.equal(capture, true);
      listeners.set(type, listener);
    },
    removeEventListener(type, listener, capture) {
      assert.equal(listeners.get(type), listener);
      assert.equal(capture, true);
      listeners.delete(type);
    },
  };
  const anchor = {
    href: "https://www.pixiv.net/artworks/123456789",
    matches(selector) {
      assert.equal(selector, THUMBNAIL_LINK_SELECTOR);
      return true;
    },
  };
  const target = {
    closest(selector) {
      assert.equal(selector, THUMBNAIL_LINK_SELECTOR);
      return anchor;
    },
  };
  const opened = [];
  const controller = createThumbnailNavigationController({
    documentRef,
    getEnabled: () => true,
    getCurrentPathname: () => "/users/123456789",
    openRef(...args) {
      opened.push(args);
    },
  });
  let prevented = false;
  let stopped = false;
  listeners.get("click")({
    button: 0,
    target,
    preventDefault() {
      prevented = true;
    },
    stopImmediatePropagation() {
      stopped = true;
    },
  });

  assert.deepEqual(opened, [
    ["https://www.pixiv.net/artworks/123456789", "_blank", "noopener,noreferrer"],
  ]);
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  controller.dispose();
  assert.equal(listeners.size, 0);
});

test("does not intercept non-thumbnail, disabled, modified, or foreign clicks", () => {
  let listener;
  const opened = [];
  let enabled = false;
  let closestResult = {
    href: "https://www.pixiv.net/artworks/123456789",
  };
  const target = { closest: () => closestResult };
  const controller = createThumbnailNavigationController({
    documentRef: {
      addEventListener(_type, callback) {
        listener = callback;
      },
      removeEventListener() {},
    },
    getEnabled: () => enabled,
    getCurrentPathname: () => "/discovery",
    openRef(url) {
      opened.push(url);
    },
  });

  listener({ button: 0, target });
  enabled = true;
  listener({ button: 1, target });
  listener({ button: 0, ctrlKey: true, target });
  listener({ button: 0, shiftKey: true, target });
  listener({ button: 0, defaultPrevented: true, target });
  closestResult = null;
  listener({ button: 0, target });
  closestResult = { href: "https://www.pixiv.net/users/123456789" };
  listener({ button: 0, target });
  closestResult = { href: "https://example.com/artworks/123456789" };
  listener({ button: 0, target });
  assert.deepEqual(opened, []);

  controller.dispose();
});

test("never intercepts thumbnails on artwork detail pages", () => {
  let listener;
  let pathname = "/artworks/123456789";
  const opened = [];
  const controller = createThumbnailNavigationController({
    documentRef: {
      addEventListener(_type, callback) {
        listener = callback;
      },
      removeEventListener() {},
    },
    getEnabled: () => true,
    getCurrentPathname: () => pathname,
    openRef(url) {
      opened.push(url);
    },
  });
  const event = {
    button: 0,
    target: {
      closest() {
        return { href: "https://www.pixiv.net/artworks/987654321" };
      },
    },
    preventDefault() {
      assert.fail("artwork detail clicks must keep Pixiv navigation");
    },
    stopImmediatePropagation() {
      assert.fail("artwork detail clicks must keep propagating");
    },
  };

  for (pathname of [
    "/artworks/123456789",
    "/en/artworks/123456789/",
    "/zh-cn/artworks/123456789",
  ]) {
    listener(event);
  }

  assert.deepEqual(opened, []);
  controller.dispose();
});

test("settings changes start and stop each feature without reloading", () => {
  let loadSettings;
  let storageListener;
  const documentListeners = new Map();
  const navigationListeners = new Map();
  const windowListeners = new Map();
  const chromeRef = {
    storage: {
      local: {
        get(defaults, callback) {
          assert.deepEqual(defaults, DEFAULT_SETTINGS);
          loadSettings = callback;
        },
      },
      onChanged: {
        addListener(callback) {
          storageListener = callback;
        },
        removeListener(callback) {
          assert.equal(callback, storageListener);
          storageListener = null;
        },
      },
    },
  };
  const runtime = createExtensionRuntime({
    chromeRef,
    windowRef: {
      location: { pathname: "/" },
      navigation: {
        addEventListener(type, callback) {
          navigationListeners.set(type, callback);
        },
        removeEventListener(type) {
          navigationListeners.delete(type);
        },
      },
      addEventListener(type, callback) {
        windowListeners.set(type, callback);
      },
      removeEventListener(type) {
        windowListeners.delete(type);
      },
      open() {},
    },
    documentRef: {
      documentElement: {},
      addEventListener(type, callback) {
        documentListeners.set(type, callback);
      },
      removeEventListener(type) {
        documentListeners.delete(type);
      },
    },
    MutationObserverRef: class {},
    setTimeoutRef() {},
    clearTimeoutRef() {},
  });

  assert.equal(documentListeners.size, 0);
  loadSettings(DEFAULT_SETTINGS);
  assert.equal(documentListeners.has("click"), true);
  assert.equal(navigationListeners.has("currententrychange"), true);
  assert.equal(windowListeners.has("pageshow"), true);

  storageListener({ autoExpand: { newValue: false } }, "local");
  assert.equal(documentListeners.has("click"), true);
  assert.equal(navigationListeners.size, 0);
  assert.equal(windowListeners.size, 0);

  storageListener(
    { openThumbnailsInNewTabs: { newValue: false } },
    "local",
  );
  assert.equal(documentListeners.size, 0);

  runtime.dispose();
  assert.equal(storageListener, null);
});

test("options page exposes two default-on switches", () => {
  const projectRoot = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(projectRoot, "options.html"), "utf8");
  assert.equal((html.match(/type="checkbox" checked/g) ?? []).length, 2);
  assert.match(html, /id="auto-expand"/);
  assert.match(html, /id="open-thumbnails"/);
  assert.ok(html.indexOf('src="settings.js"') < html.indexOf('src="options.js"'));
});

test("manifest is the single version source for quick-release", () => {
  const projectRoot = path.join(__dirname, "..");
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"),
  );
  assert.equal("version" in packageJson, false);
  assert.equal(
    packageJson.scripts["build:quick-release"],
    "node scripts/build-quick-release.js",
  );
  assert.equal(
    JSON.parse(
      fs.readFileSync(
        path.join(projectRoot, "quick-release", "manifest.json"),
        "utf8",
      ),
    ).version,
    JSON.parse(
      fs.readFileSync(path.join(projectRoot, "manifest.json"), "utf8"),
    ).version,
  );
});

test("runtime contains no localized target labels", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "content.js"),
    "utf8",
  );
  for (const forbiddenLabel of [
    "\u9605\u8bfb\u4f5c\u54c1",
    "\u67e5\u770b\u5168\u90e8",
    "See all",
    "Show all",
    "\u3059\u3079\u3066\u898b\u308b",
  ]) {
    assert.equal(source.includes(forbiddenLabel), false);
  }
  assert.equal(
    BUTTON_CANDIDATE_SELECTOR,
    'button[type="button"]',
  );
});
