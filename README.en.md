# Pixiv Lightweight Helper / Pixiv 轻量助手

[简体中文](README.md) | **English**

A lightweight Chrome extension that auto-expands Pixiv artworks and opens artwork thumbnails in new tabs.

## Features

- Auto-expand triggers when an artwork opens or the page switches to another artwork.
- A normal left-click on a Pixiv artwork thumbnail opens it in a new tab.
- Both features are enabled by default and can be switched off separately.
- Does not read button text or use OCR.
- Runs only on `pixiv.net`, with no persistent background process or polling.
- Stops observing the artwork page immediately after expanding it.

Ctrl/Cmd-click, Shift-click, and middle-click keep their normal browser behavior. Title, author, and bookmark links are not intercepted.
New-tab thumbnail handling is always disabled on artwork detail pages
(`/artworks/{ID}`); this fixed exception has no separate switch.

## Install

1. Download or clone this repository.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the `quick-release` folder inside this project.

To update the extension, download or pull the latest files and click the
reload button on the extension card.

## Settings

Open `chrome://extensions/`, find the extension, then select **Details** →
**Extension options**. Changes apply immediately to open Pixiv tabs.

## Privacy

The extension does not collect data, make network requests, or store browsing history. It stores only the two switch values in Chrome's local extension storage.

## Test

```bash
npm test
```

If the expansion component is missing or ambiguous, the extension stops instead
of guessing another button.
