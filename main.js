(function () {
  'use strict';

  /* ---------------- Theme ---------------- */
  var root = document.documentElement;
  var THEME_KEY = '001oh-theme';
  var meta = document.getElementById('themeColor');
  var toggle = document.getElementById('themeToggle');
  var label = document.getElementById('themeText');
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  var themeTimer = 0;

  function getStored() {
    try {
      var v = localStorage.getItem(THEME_KEY);
      return (v === 'light' || v === 'dark') ? v : null;
    } catch (e) { return null; }
  }
  function current() { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function paintUI() {
    var t = current();
    if (label) label.textContent = t === 'light' ? '浅色' : '深色';
    if (toggle) toggle.setAttribute('aria-label', '切换到' + (t === 'light' ? '深色' : '浅色') + '主题');
    if (meta) meta.setAttribute('content', t === 'light' ? '#F4FAFB' : '#101316');
  }
  function applyTheme(t, animate) {
    if (t !== 'light' && t !== 'dark') return;
    if (animate) {
      root.classList.add('theme-transition');
      clearTimeout(themeTimer);
      themeTimer = setTimeout(function () { root.classList.remove('theme-transition'); }, 300);
    }
    root.setAttribute('data-theme', t);
    paintUI();
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: t } }));
  }
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = current() === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      applyTheme(next, true);
    });
  }
  if (mq) {
    var onSystem = function (e) { if (!getStored()) applyTheme(e.matches ? 'light' : 'dark', true); };
    if (mq.addEventListener) mq.addEventListener('change', onSystem);
    else if (mq.addListener) mq.addListener(onSystem);
  }
  paintUI();

  /* ---------------- Scroll reveal ---------------- */
  var revealItems = Array.prototype.slice.call(document.querySelectorAll('.reveal-scroll'));
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function showAllReveals() {
    for (var i = 0; i < revealItems.length; i++) revealItems[i].classList.add('is-in');
  }
  if (!('IntersectionObserver' in window) || (reduce && reduce.matches)) {
    showAllReveals();
  } else {
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          entries[i].target.classList.add('is-in');
          io.unobserve(entries[i].target);
        }
      }
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    for (var j = 0; j < revealItems.length; j++) io.observe(revealItems[j]);
  }

  /* ---------------- Particle field ---------------- */
  var canvas = document.getElementById('field');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var dpr = 1, w = 0, h = 0, pts = [], bursts = [], raf = 0, last = 0;
    var running = false;
    var ink = readInk();
    var pointer = { x: -999, y: -999, active: false };

    function readInk() {
      var v = getComputedStyle(root).getPropertyValue('--canvas-rgb').trim();
      return v || '197, 244, 103';
    }
    function desiredCount() {
      if (w <= 640) return 12;
      if (w <= 1024) return 22;
      return 36;
    }
    function build(n) {
      var old = pts;
      pts = [];
      for (var i = 0; i < n; i++) {
        var p = old[i];
        if (!p) {
          p = {
            x: Math.random() * w,
            y: Math.random() * h,
            vx: (Math.random() - 0.5) * 9,
            vy: (Math.random() - 0.5) * 9,
            r: 0.8 + Math.random() * 1.3,
            o: 0.25 + Math.random() * 0.45
          };
        } else {
          p.x = Math.min(p.x, w);
          p.y = Math.min(p.y, h);
        }
        pts.push(p);
      }
      bursts = [];
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build(desiredCount());
    }
    function frame(ts) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (!last) last = ts;
      var dt = Math.min((ts - last) / 1000, 0.05);
      last = ts;
      ctx.clearRect(0, 0, w, h);
      var i, j, p;
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        if (pointer.active) {
          var dx = p.x - pointer.x, dy = p.y - pointer.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < 15000 && d2 > 1) {
            var d = Math.sqrt(d2);
            var f = (1 - d / 122) * 34;
            p.vx += (dx / d) * f * dt;
            p.vy += (dy / d) * f * dt;
          }
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.995;
        p.vy *= 0.995;
        if (Math.abs(p.vx) < 2.2) p.vx += (p.vx >= 0 ? 1 : -1) * 3 * dt;
        if (Math.abs(p.vy) < 2.2) p.vy += (p.vy >= 0 ? 1 : -1) * 3 * dt;
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;
        if (p.y < -12) p.y = h + 12;
        if (p.y > h + 12) p.y = -12;
      }
      ctx.lineWidth = 1;
      for (i = 0; i < pts.length; i++) {
        for (j = i + 1; j < pts.length; j++) {
          var ax = pts[i].x - pts[j].x, ay = pts[i].y - pts[j].y;
          var dd2 = ax * ax + ay * ay;
          if (dd2 < 12100) {
            var a = (1 - Math.sqrt(dd2) / 110) * 0.12;
            ctx.strokeStyle = 'rgba(' + ink + ',' + a.toFixed(3) + ')';
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();
          }
        }
      }
      if (pointer.active) {
        for (i = 0; i < pts.length; i++) {
          p = pts[i];
          var mx = p.x - pointer.x, my = p.y - pointer.y;
          var md2 = mx * mx + my * my;
          if (md2 < 22500) {
            var ma = (1 - Math.sqrt(md2) / 150) * 0.2;
            ctx.strokeStyle = 'rgba(' + ink + ',' + ma.toFixed(3) + ')';
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        ctx.fillStyle = 'rgba(' + ink + ',' + p.o.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (i = bursts.length - 1; i >= 0; i--) {
        var b = bursts[i];
        b.life -= dt;
        if (b.life <= 0) { bursts.splice(i, 1); continue; }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.96;
        b.vy *= 0.96;
        var k = Math.max(b.life / b.ttl, 0);
        ctx.fillStyle = 'rgba(' + ink + ',' + (k * b.o).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * k + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function burst(x, y) {
      var n = w <= 640 ? 7 : 11;
      for (var i = 0; i < n; i++) {
        var ang = (Math.PI * 2 * i) / n + Math.random() * 0.5;
        var sp = 18 + Math.random() * 46;
        var ttl = 0.45 + Math.random() * 0.35;
        bursts.push({
          x: x, y: y,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          life: ttl, ttl: ttl,
          r: 1.2 + Math.random() * 1.6,
          o: 0.45 + Math.random() * 0.4
        });
      }
      if (bursts.length > 80) bursts.splice(0, bursts.length - 80);
    }
    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        ctx.fillStyle = 'rgba(' + ink + ',0.32)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function start() {
      if (reduce && reduce.matches) { stop(); drawStatic(); return; }
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function onMove(e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = e.pointerType !== 'touch';
    }
    function onLeave() {
      pointer.active = false;
      pointer.x = -999;
      pointer.y = -999;
    }
    function onDown(e) {
      if (reduce && reduce.matches) return;
      if (e.button !== undefined && e.button !== 0) return;
      burst(e.clientX, e.clientY);
    }
    function onResize() {
      resize();
      if (reduce && reduce.matches) drawStatic();
    }
    resize();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    window.addEventListener('blur', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('themechange', function () {
      ink = readInk();
      if (reduce && reduce.matches) drawStatic();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', start);
    start();
  }
})();
