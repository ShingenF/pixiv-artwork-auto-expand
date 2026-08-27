"use strict";

const ARTWORK_PATH_PATTERN =
  /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?artworks\/([1-9]\d*)\/?$/i;

// Pixiv's styled-component class hashes change between deployments. The
// expand control has a stable button shape: two text/icon slots, both leaf
// elements, and no embedded graphic. Its label is deliberately never read.
const PIXIV_COMPONENT_SELECTOR = 'button[type="button"]';
const GRAPHIC_SELECTOR = "svg, img, pixiv-icon";

const OBSERVER_DEADLINE_MS = 10_000;

function getArtworkId(pathname) {
  return ARTWORK_PATH_PATTERN.exec(pathname)?.[1] ?? null;
}

function getReadySelector(artworkId) {
  return (
    '[data-ga4-label="work_content"]' +
    `[data-ga4-entity-id="illust/${artworkId}"]`
  );
}

function isExpansionComponent(component) {
  if (component?.tagName?.toLowerCase?.() !== "button") return false;

  const children = Array.from(component.children ?? []);
  if (children.length !== 2) return false;

  const hasTwoLeafSlots = children.every(
    (child) =>
      ["DIV", "SPAN"].includes(child.tagName) &&
      (child.children?.length ?? 0) === 0,
  );
  if (!hasTwoLeafSlots) return false;

  return component.querySelector?.(GRAPHIC_SELECTOR) == null;
}

function findExpansionComponent(root, artworkId) {
  // During a Pixiv SPA transition, the old artwork can remain in the DOM for a
  // moment. Requiring the new artwork's entity id prevents clicking stale UI.
  const workContent = root.querySelector(getReadySelector(artworkId));
  const figcaption = workContent?.closest?.("figcaption");
  const artworkContainer =
    figcaption?.closest?.("figure") ?? figcaption?.parentElement;
  if (artworkContainer === undefined || artworkContainer === null) return null;

  const components = Array.from(
    artworkContainer.querySelectorAll(PIXIV_COMPONENT_SELECTOR),
  ).filter(
    (component) =>
      !(
        typeof figcaption.contains === "function" &&
        figcaption.contains(component)
      ),
  );
  const expansionComponents = components.filter(isExpansionComponent);
  return expansionComponents.length === 1 ? expansionComponents[0] : null;
}

function canClick(component) {
  return (
    component !== null &&
    component.disabled !== true &&
    component.getAttribute?.("aria-disabled") !== "true"
  );
}

function createController({
  windowRef,
  documentRef,
  MutationObserverRef,
  setTimeoutRef,
  clearTimeoutRef,
}) {
  let observer = null;
  let deadlineTimer = null;
  let lastArtworkId;
  let scanVersion = 0;

  function cancelActiveScan() {
    observer?.disconnect();
    observer = null;

    if (deadlineTimer !== null) clearTimeoutRef(deadlineTimer);
    deadlineTimer = null;
  }

  function armForCurrentLocation({ force = false } = {}) {
    const artworkId = getArtworkId(windowRef.location.pathname);
    if (!force && artworkId === lastArtworkId) return;
    lastArtworkId = artworkId;

    cancelActiveScan();
    if (artworkId === null) return;

    const version = ++scanVersion;

    function stillCurrent() {
      return (
        version === scanVersion &&
        getArtworkId(windowRef.location.pathname) === artworkId
      );
    }

    function clickAndRelease(component) {
      if (!canClick(component) || !stillCurrent()) return false;
      cancelActiveScan();
      component.click();
      return true;
    }

    function inspect() {
      if (!stillCurrent()) {
        cancelActiveScan();
        return;
      }

      const component = findExpansionComponent(documentRef, artworkId);
      clickAndRelease(component);
    }

    observer = new MutationObserverRef(inspect);
    observer.observe(documentRef.documentElement, {
      childList: true,
      subtree: true,
    });

    deadlineTimer = setTimeoutRef(() => {
      if (stillCurrent()) cancelActiveScan();
    }, OBSERVER_DEADLINE_MS);

    inspect();
  }

  const onEntryChange = () => armForCurrentLocation();
  const onPageShow = (event) => {
    if (event.persisted) armForCurrentLocation({ force: true });
  };
  const navigationRef = windowRef.navigation;

  if (navigationRef?.addEventListener) {
    navigationRef.addEventListener("currententrychange", onEntryChange);
  } else {
    windowRef.addEventListener("popstate", onEntryChange);
  }
  windowRef.addEventListener("pageshow", onPageShow);

  armForCurrentLocation();

  return {
    dispose() {
      scanVersion += 1;
      cancelActiveScan();
      if (navigationRef?.removeEventListener) {
        navigationRef.removeEventListener("currententrychange", onEntryChange);
      } else {
        windowRef.removeEventListener("popstate", onEntryChange);
      }
      windowRef.removeEventListener("pageshow", onPageShow);
    },
  };
}

if (
  typeof window !== "undefined" &&
  typeof document !== "undefined" &&
  typeof MutationObserver !== "undefined"
) {
  createController({
    windowRef: window,
    documentRef: document,
    MutationObserverRef: MutationObserver,
    setTimeoutRef: setTimeout,
    clearTimeoutRef: clearTimeout,
  });
}

if (typeof module !== "undefined") {
  module.exports = {
    ARTWORK_PATH_PATTERN,
    PIXIV_COMPONENT_SELECTOR,
    createController,
    findExpansionComponent,
    getArtworkId,
  };
}
