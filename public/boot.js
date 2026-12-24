// Runs before the first paint. It has its own file so the page needs no inline
// script, and the content security policy can forbid them all.
(function () {
  var html = document.documentElement, theme = null, dark = false;
  html.classList.add("js");
  var bar = document.querySelector('meta[name="theme-color"]');
  // Another screen was asked for, so do not flash the prerendered landing page.
  if (location.hash.length > 2) { html.classList.add("away"); bar.content = "#f4f6fb"; }
  try { theme = localStorage.getItem("df-theme"); } catch (e) { /* storage is blocked */ }
  dark = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  if (dark) {
    html.classList.add("dark");
    bar.content = "#0d1528";
  }
  // Some hosts cannot send frame-ancestors. Never show working buttons inside someone else's page.
  if (window.top !== window.self) {
    try { void window.top.location.href; } catch (e) { html.classList.add("framed"); }
  }
})();
