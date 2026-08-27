# Pixiv 作品自动展开 / Artwork Auto-Expand

[简体中文](README.md) | **English**

A lightweight Chrome extension that automatically clicks Pixiv's artwork expand/read component.

## Features

- Runs only on Pixiv artwork pages.
- Triggers when an artwork opens or the page switches to another artwork.
- Does not read button text or use OCR.
- No background process, polling, or extra permissions.
- Stops observing the page immediately after clicking.

## Install

1. Download or clone this repository.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the `quick-release` folder inside this project.

To update the extension, download or pull the latest files and click the
reload button on the extension card.

## Privacy

The extension does not collect data, make network requests, or store browsing history.

## Test

```bash
npm test
```

If the verified target marker is missing or ambiguous, the extension stops
instead of guessing another button.
