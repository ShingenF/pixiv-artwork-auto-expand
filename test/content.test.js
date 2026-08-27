"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  PIXIV_COMPONENT_SELECTOR,
  createController,
  findExpansionComponent,
  getArtworkId,
} = require("../content.js");

const ARTWORK_A = "123456789";
const ARTWORK_B = "987654321";

function fakeRoot({ artworkId, named = [], hasContainer = true }) {
  const artworkContainer = {
    querySelectorAll(selector) {
      if (selector === PIXIV_COMPONENT_SELECTOR) return named;
      throw new Error(`Unexpected selector: ${selector}`);
    },
  };
  const workContent = {
    closest(selector) {
      assert.equal(selector, "figcaption");
      return hasContainer ? { parentElement: artworkContainer } : null;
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
    children: [
      { tagName: "DIV", children: [] },
      { tagName: "DIV", children: [] },
    ],
    ...overrides,
  };
}

test("recognizes only exact Pixiv artwork paths", () => {
  assert.equal(getArtworkId(`/artworks/${ARTWORK_A}`), ARTWORK_A);
  assert.equal(getArtworkId(`/en/artworks/${ARTWORK_B}/`), ARTWORK_B);
  assert.equal(getArtworkId(`/zh-cn/artworks/${ARTWORK_B}`), ARTWORK_B);
  assert.equal(getArtworkId("/users/123/artworks"), null);
  assert.equal(getArtworkId("/artworks/not-a-number"), null);
});

test("selects the supplied Pixiv styled-component without reading its label", () => {
  const component = fakeExpansionComponent();
  assert.equal(
    findExpansionComponent(
      fakeRoot({ artworkId: ARTWORK_A, named: [component] }),
      ARTWORK_A,
    ),
    component,
  );
});

test("matches the expand control by stable structure when its class hash changes", () => {
  const component = {
    tagName: "BUTTON",
    children: [
      { tagName: "DIV", children: [] },
      { tagName: "DIV", children: [] },
    ],
    querySelector(selector) {
      assert.equal(selector, "svg, img, pixiv-icon");
      return null;
    },
  };
  const workContent = {
    closest(selector) {
      assert.equal(selector, "figcaption");
      return {
        contains(candidate) {
          return candidate === workContent;
        },
        parentElement: {
          querySelectorAll(selector) {
            assert.equal(selector, 'button[type="button"]');
            return [component];
          },
        },
      };
    },
  };

  assert.equal(
    findExpansionComponent(
      {
        querySelector() {
          return workContent;
        },
      },
      ARTWORK_A,
    ),
    component,
  );
});

test("uses the nearest artwork figure when the caption has an extra wrapper", () => {
  const component = fakeExpansionComponent({ className: "sc-another-hash-0" });
  const figure = {
    querySelectorAll(selector) {
      assert.equal(selector, 'button[type="button"]');
      return [component];
    },
  };
  const figcaption = {
    closest(selector) {
      assert.equal(selector, "figure");
      return figure;
    },
    contains() {
      return false;
    },
    parentElement: { querySelectorAll: () => [] },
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
    component,
  );
});

test("does not guess when more than one button has the expansion shape", () => {
  const componentA = fakeExpansionComponent({ className: "sc-new-hash-a" });
  const componentB = fakeExpansionComponent({ className: "sc-new-hash-b" });
  assert.equal(
    findExpansionComponent(
      fakeRoot({ artworkId: ARTWORK_A, named: [componentA, componentB] }),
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
        named: [{}],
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
  const root = fakeRoot({ artworkId: ARTWORK_A, named: [component] });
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

test("keeps observing until a late component appears", () => {
  const named = [];
  let clicks = 0;
  const root = fakeRoot({ artworkId: ARTWORK_B, named });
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
  named.push(fakeExpansionComponent({
    click() {
      clicks += 1;
    },
    getAttribute() {
      return null;
    },
  }));
  observer.callback();

  assert.equal(clicks, 1);
  assert.equal(observer.disconnected, true);
  controller.dispose();
});

test("manifest has no persistent background process or requested permissions", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"),
  );
  assert.equal(manifest.manifest_version, 3);
  assert.equal("background" in manifest, false);
  assert.equal("permissions" in manifest, false);
  assert.deepEqual(manifest.content_scripts[0].js, ["content.js"]);
});

test("quick-release contains only synchronized runtime files", () => {
  const projectRoot = path.join(__dirname, "..");
  const releaseRoot = path.join(projectRoot, "quick-release");
  assert.deepEqual(fs.readdirSync(releaseRoot).sort(), [
    "content.js",
    "manifest.json",
  ]);
  for (const fileName of ["content.js", "manifest.json"]) {
    assert.equal(
      fs.readFileSync(path.join(releaseRoot, fileName), "utf8"),
      fs.readFileSync(path.join(projectRoot, fileName), "utf8"),
    );
  }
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
  assert.equal(source.includes("sc-a4e9ec8d-0"), false);
});
