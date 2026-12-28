// The front page's own script, written into the page after it (scripts/front-page.ts). The game is not started, nor its
// code read, until PLAY is pressed (the owner, 2026-12-27: "one big pain about the game ... is the long loading time
// people hate that"): on a computer its files come down meanwhile, a few at a time and behind everything else.
(function () {
  var F = window.__front, D = document, root = D.documentElement, front = D.getElementById('front');
  if (!F.on) {
    front.parentNode.removeChild(front);
    var css = D.getElementById('front-css');
    css.parentNode.removeChild(css);
    return;
  }
  root.classList.add('fr-js');
  var each = function (q, f) { Array.prototype.forEach.call(front.querySelectorAll(q), f); };
  var is = function (q) { return !!window.matchMedia && matchMedia(q).matches; };
  var net = navigator.connection || {}, thrifty = !!net.saveData || /2g|3g/.test(net.effectiveType || '');
  var still = is('(prefers-reduced-motion: reduce)'), desk = is('(pointer: fine)') && !thrifty;

  // (words small enough to need it can be made larger here with two fingers; the game holds the page still, as it did)
  var port = D.querySelector('meta[name=viewport]'), held = port.content;
  port.content = 'width=device-width, initial-scale=1, viewport-fit=cover';

  // ------------------------------------------------------------------ PLAY
  var going = false;
  var tag = function (html) {
    var t = D.createElement('template'), n;
    t.innerHTML = html;
    n = t.content.firstChild;
    if (n.nodeName !== 'SCRIPT') return n;
    // (a script made of written markup never runs: made again by hand)
    var s = D.createElement('script');
    Array.prototype.forEach.call(n.attributes, function (a) { s.setAttribute(a.name, a.value); });
    return s;
  };
  function play() {
    if (going) return;
    going = true;
    F.stop();
    root.classList.add('fr-going');
    each('video', function (v) { v.pause(); });
    // (the loading screen's own styles first, held back until all are in, and put on as this page is taken away: one cut)
    // (the dev page's come with its script, too late for that: one is asked for by itself there)
    var sheets = F.tags.filter(function (t) { return /rel="stylesheet"/.test(t); }).concat('/*SHEETS*/').map(tag), left = sheets.length, done = false;
    var one = function () { if (--left <= 0) go(); };
    function go() {
      if (done) return;
      done = true;
      sheets.forEach(function (s) { s.media = 'all'; });
      port.content = held;
      root.classList.remove('front', 'fr-js', 'fr-going');
      front.parentNode.removeChild(front);
      var css = D.getElementById('front-css');
      css.parentNode.removeChild(css);
      scrollTo(0, 0);
      window.__boot.go();
      F.tags.forEach(function (t) { if (!/rel="stylesheet"/.test(t)) (/^<script/.test(t) ? D.body : D.head).appendChild(tag(t)); });
    }
    sheets.forEach(function (s) { s.media = 'print'; s.onload = s.onerror = one; D.head.appendChild(s); });
    if (!left) setTimeout(go, 260);
    else setTimeout(go, 8000);
  }
  each('.fr-play', function (b) { b.addEventListener('click', play); });
  addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.repeat || going || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('a, button, video, summary')) return;
    e.preventDefault();
    play();
  });

  // ------------------------------------------------------------------ what moves
  var top = front.querySelector('.fr-top'), hero = front.querySelector('.fr-hero');
  var watch = window.IntersectionObserver;
  if (watch) {
    new watch(function (l) { top.classList.toggle('on', !l[0].isIntersecting); }, { rootMargin: '-72px 0px 0px 0px' }).observe(front.querySelector('.fr-hero .fr-play'));
    var seen = new watch(function (l) { l.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('seen'); seen.unobserve(x.target); } }); }, { rootMargin: '0px 0px -9% 0px' });
    each('.rv', function (el) { seen.observe(el); });
  } else {
    top.classList.add('on');
    each('.rv', function (el) { el.classList.add('seen'); });
  }

  // the film over the first picture: sent for once that is painted, on a computer, for whoever has not asked for stillness
  var film = front.querySelector('.fr-film'), hold = front.querySelector('.fr-hold'), wanted = true;
  if (film && desk && !still) {
    var run = function (yes) { if (yes && wanted && !going) { var p = film.play(); if (p) p.catch(function () {}); } else film.pause(); };
    film.addEventListener('playing', function () { film.classList.add('on'); hold.hidden = false; });
    hold.addEventListener('click', function () { wanted = film.paused; run(wanted); hold.textContent = wanted ? 'Pause film' : 'Play film'; });
    after(function () {
      film.src = film.getAttribute('data-src');
      run(true);
      if (watch) new watch(function (l) { run(l[0].isIntersecting); }).observe(hero);
    });
  }

  // the trailer: fetched when it is pressed, with its sound
  var frame = front.querySelector('.fr-trailer');
  if (frame) {
    var tv = frame.querySelector('video'), start = frame.querySelector('.fr-start');
    start.addEventListener('click', function () {
      tv.src = tv.getAttribute('data-src');
      tv.controls = true;
      frame.classList.add('on');
      tv.play().catch(function () {});
      tv.focus();
    });
  }

  function after(f) {
    var soon = function () { setTimeout(f, 300); };
    if (D.readyState === 'complete') soon();
    else addEventListener('load', soon);
  }

  // ------------------------------------------------------------------ the game's first files, ahead
  //
  // The list is made with the site (scripts/front-page.ts): the map, then what the menu needs, each by the address the
  // game will ask for it by. Nothing is kept here: they lie in the browser's cache until the game comes for them. A few at
  // a time, none while the trailer is on or the page is out of sight; and none on a phone, or where data is dear.
  var stop = false, line = [], open = 0, MOST = 4;
  F.stop = function () { stop = true; };
  F.got = 0;
  function more() {
    if (stop) return;
    if (D.hidden || (tv && !tv.paused && !tv.ended)) return void setTimeout(more, 1000);
    while (open < MOST && line.length) one(line.shift());
  }
  function one(url) {
    open++;
    fetch(url, { priority: 'low' }).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) { F.got += b ? b.byteLength : 0; }, function () {}).then(function () { open--; more(); });
  }
  if (desk && window.fetch && '/*AHEAD*/') after(function () {
    setTimeout(function () {
      if (stop) return;
      F.tags.forEach(function (t) { var u = /(?:src|href)="([^"]+)"/.exec(t); if (u) line.push(u[1]); });
      fetch('/front-ahead.json', { priority: 'low' }).then(function (r) { return r.json(); }).then(function (l) { line = line.concat(l); more(); }, more);
    }, film ? 3500 : 1200);
  });
})();
