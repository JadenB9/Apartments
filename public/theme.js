// The theme saved by j4den.com wins, else the device setting. It is always
// written out, "dark" too: the site's back link falls back to the device
// setting when the page doesn't say. Runs before paint so there's no flash.
(function () {
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  var light = saved ? saved === "light"
    : matchMedia("(prefers-color-scheme: light)").matches;
  document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
})();
