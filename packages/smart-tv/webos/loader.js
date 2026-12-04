// Covers the blank page at launch with the studio logo.
(function () {
  var inflight = 0;

  // Counted so the cover can wait for the first requests to finish.
  var nativeFetch = window.fetch;
  if (nativeFetch)
    window.fetch = function () {
      inflight++;
      var request = nativeFetch.apply(this, arguments);
      var done = function () {
        inflight--;
      };
      request.then(done, done);
      return request;
    };

  // Pictures on screen still loading, or not given a source yet by the app's image cache.
  function pending() {
    var imgs = document.images;
    for (var i = 0; i < imgs.length; i++) {
      var r = imgs[i].getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight)
        continue;
      if (r.right < 0 || r.left > innerWidth) continue;
      if (!imgs[i].getAttribute('src') || !imgs[i].complete) return true;
    }
    return false;
  }

  var shown = Date.now();
  // The TV's own launch screen (appinfo splashBackground), logo and all, so nothing changes until the app fades in.
  var cover = document.createElement('div');
  cover.style.cssText =
    'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;' +
    'background:#030814 url(splash.png) center/cover;transition:opacity .4s;pointer-events:none';
  document.documentElement.appendChild(cover);

  var settledAt = 0;
  var timer = setInterval(function () {
    var root = document.getElementById('root');
    var now = Date.now();
    // Held 2 s at least, so it never just flashes.
    if (!root || !root.childNodes.length || now - shown < 2000) return;
    // The first screen's pictures are fetched and saved under the cover, not under a click; 5 s at most.
    if (now - shown < 5000) {
      if (inflight > 0 || pending()) return void (settledAt = 0);
      // A moment for the saves that follow each load.
      if (!settledAt) return void (settledAt = now);
      if (now - settledAt < 500) return;
    }
    clearInterval(timer);
    cover.style.opacity = '0';
    setTimeout(function () {
      cover.parentNode.removeChild(cover);
    }, 450);
  }, 100);
})();
