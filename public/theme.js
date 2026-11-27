// Applies the reader's saved theme before the page paints, so no other theme flashes first.
// Loaded as a blocking external script from <head> (the CSP allows no inline scripts).
// The key and values match src/graph/preferences.ts: "color" is the default, and anything else stored
// (the retired "system" choice, or a value we do not know) becomes it.
(function () {
  var theme = "color";
  try {
    var stored = localStorage.getItem("dld-theme");
    if (stored === "light" || stored === "dark") theme = stored;
  } catch (error) {
    // Storage can be blocked: the default applies.
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
