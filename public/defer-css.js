// Turns the icon stylesheets (media="print" in index.html) into normal stylesheets once the
// document is parsed, so they no longer block first paint. External file (not an inline
// onload handler) so it also works under an enforcing Content-Security-Policy.
document.querySelectorAll('link[data-defer-css]').forEach(function (l) { l.media = 'all'; });
