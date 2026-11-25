// Applies the reader's saved theme before the page paints, so a dark choice never flashes light.
// Loaded as a blocking external script from <head> (the CSP allows no inline scripts).
// The key and values match src/graph/preferences.ts.
(function () {
  try {
    var theme = localStorage.getItem("dld-theme");
    if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
  } catch (error) {
    // Storage can be blocked: the system's colour scheme applies.
  }
})();
