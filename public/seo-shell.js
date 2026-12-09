// Runs synchronously right after the static SEO shell in index.html: the shell is the
// crawlable HTML for the home page only, so on every other path (QR menus, admin, restaurant
// pages) it is removed before first paint. React replaces it on `/` once the app mounts.
(function () {
  if (window.location.pathname !== '/') {
    var el = document.getElementById('seo-shell');
    if (el) el.remove();
  }
})();
