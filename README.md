# Ap's time

A clean browser extension for focus sessions with:
- Timer (runs even if popup closes)
- Stopwatch
- Dark and light themes
- Time reached popup + browser notification

## Load in Chrome / Edge

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder: `/home/abhishek/Programs/extension`.

## Use

1. Open extension popup.
2. Set timer hours/minutes/seconds and click **Start**.
3. Use **Pause** / **Reset** as needed.
4. Switch to **Stopwatch** tab if needed.
5. Toggle **Light/Dark** using top-right button.

When timer reaches zero, you get:
- In-popup modal: "Time reached"
- Browser notification from service worker
