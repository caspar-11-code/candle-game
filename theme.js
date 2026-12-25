/*!
Required Notice: Copyright 2026 Kacper (KWH), https://candles.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/candle-game/blob/main/LICENSE
*/
/* Runs in <head>, before the first paint, so the page never flashes in the wrong theme. */
"use strict";

(function () {
  let p = null;
  try { p = JSON.parse(localStorage.getItem("candle.prefs.v1")); } catch { /* storage may be blocked */ }
  const light = !!p && p.theme === "light";
  document.documentElement.dataset.theme = light ? "light" : "dark";
  if (p && p.cb === true) document.documentElement.dataset.cb = "1";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = light ? "#f3f6fb" : "#0a0e16";
})();
