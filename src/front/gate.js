// The front page or the game: settled in the page's head, before anything is drawn (put there by scripts/front-page.ts,
// as plain script, for a browser too old for the game must still be told so). The front page is the bare address and
// nothing else: a word on it the game reads (?server, ?at, ?kit, ?join ...), or any other address (/zona, /store), goes
// straight in, by the very tags the page always had. What an advert or a link adds of its own is not such a word: whoever
// came by one is a visitor like any other.
(function () {
  var THEIRS = /^(gclid|gbraid|wbraid|gad_[a-z]+|fbclid|twclid|ttclid|msclkid|ref|utm_[a-z_]+)$/;
  var said = location.search.slice(1).split('&').filter(function (w) { return w && !THEIRS.test(w.split('=')[0]); });
  var F = (window.__front = { on: location.pathname === '/' && !said.length, tags: '/*TAGS*/' });
  // (the first picture asked for before the page is read down to it: the tall one where the screen is held upright)
  if (F.on) {
    document.write('<link rel="preload" as="image" type="image/webp" fetchpriority="high" href="/front/hero-tall.webp" media="(max-aspect-ratio: 4/5)"><link rel="preload" as="image" type="image/webp" fetchpriority="high" imagesrcset="/front/hero-1600.webp 1600w, /front/hero.webp 2560w" imagesizes="100vw" media="(min-aspect-ratio: 4/5) and (max-width: 1700px)"><link rel="preload" as="image" type="image/webp" fetchpriority="high" href="/front/hero.webp" media="(min-aspect-ratio: 4/5) and (min-width: 1701px)">');
    return;
  }
  document.documentElement.classList.remove('front');
  document.write(F.tags.join(''));
})();
