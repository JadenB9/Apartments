// Dark unless light was picked on j4den.com, like the rest of the site. It is
// always written out, "dark" too: the site's back link falls back to the device
// setting when the page doesn't say. Runs before paint so there's no flash.
(function () {
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  var light = saved === "light";
  document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
})();
