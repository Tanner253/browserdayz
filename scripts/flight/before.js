// Run in the page before anything of the game's (scripts/flight.mjs): what is sent to the card counted, and the pointer.
(() => {
  // (On Windows even a hidden Chrome takes the owner's REAL cursor when a page is granted pointer lock: this stands in
  // for it, and answers as Chrome does, yes only after a click or a key.)
  let held = null;
  const tell = (name) => queueMicrotask(() => document.dispatchEvent(new Event(name)));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held });
  Element.prototype.requestPointerLock = function () {
    if (!navigator.userActivation?.isActive) { tell('pointerlockerror'); return Promise.reject(new DOMException('no click or key press before it', 'NotAllowedError')); }
    held = this; tell('pointerlockchange'); return Promise.resolve();
  };
  Document.prototype.exitPointerLock = function () { if (held) { held = null; tell('pointerlockchange'); } };

  const S = (window.__sent = { tex: 0, texB: 0, buf: 0, bufB: 0, link: 0, big: [] }), P = WebGL2RenderingContext.prototype;
  const count = (names, n, bytes) => {
    for (const name of names) {
      const real = P[name];
      P[name] = function (...a) {
        const t = performance.now(), r = real.apply(this, a), ms = performance.now() - t, b = bytes?.(a) ?? 0;
        S[n]++;
        if (bytes) S[n + 'B'] += b;
        // (the big ones by name: over half a megabyte, or two milliseconds)
        if ((b > 5e5 || ms > 2) && S.big.length < 4000) S.big.push([+t.toFixed(1), name, b, +ms.toFixed(1)]);
        return r;
      };
    }
  };
  const picture = (a) => { const s = a[a.length - 1] ?? a[a.length - 2]; return s?.byteLength ?? (s?.width ? s.width * s.height * 4 : 0); };
  count(['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'texStorage2D', 'texStorage3D', 'generateMipmap'], 'tex', picture);
  count(['bufferData', 'bufferSubData'], 'buf', (a) => (typeof a[1] === 'number' ? (a[4] !== undefined ? a[4] * a[2].BYTES_PER_ELEMENT : a[2]?.byteLength ?? a[1]) : a[1]?.byteLength ?? 0));
  count(['linkProgram'], 'link');
})();
