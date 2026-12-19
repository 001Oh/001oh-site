/* 001Oh.Online — Dynamic hourglass clock (standalone component) */
(function () {
  'use strict';
  var canvas = document.getElementById('hourglassCanvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  var W = 500, H = 490, CX = 250, SAND_CX = 374;
  var TOP_Y = 54, HOLE_RX = 82, HOLE_RY = 18, BOTTOM_Y = 440;
  var TRI_TOP = 116, TRI_APEX = 258, TRI_HALF = 74;
  var CLOCK_CY = 336, DIGIT_W = 40, DIGIT_H = 64, DIGIT_GAP = 10, COLON_W = 14;
  var CLOCK_TOP = CLOCK_CY - DIGIT_H / 2;
  var SAND_FULL_Y = 170, SAND_LOW_Y = 230, SAND_DIP = 5;
  var GRAVITY = 180;
  var root = document.documentElement;
  var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var maskCanvas = document.createElement('canvas');
  maskCanvas.width = W; maskCanvas.height = H;
  var maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });

  var state = {
    maskData: null,
    topCols: [],
    secondCols: [],
    minuteCols: [],
    glyphs: [],
    timeText: '00:00:00',
    lastMinute: '',
    lastSec: -1,
    reduce: false,
    small: false,
    level: 0.14,
    phase: 'drain',
    topAcc: 0,
    outAcc: 0,
    topP: [],
    streamP: [],
    sparks: [],
    settled: [],
    absorbs: [],
    surfaceSparks: [],
    grains: [],
    contacts: 0,
    secondContacts: 0,
    minuteContacts: 0,
    dpr: 1,
    raf: 0,
    lastTs: 0,
    running: false
  };

  function hexToRgb(hex) {
    hex = String(hex).replace('#', '');
    if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    var n = parseInt(hex, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var pal = null;
  function refreshPalette() {
    var cs = getComputedStyle(root);
    var accent = (cs.getPropertyValue('--accent') || '#C5F467').trim();
    var text = (cs.getPropertyValue('--text') || '#E8F0F2').trim();
    var line = (cs.getPropertyValue('--hg-line') || '#44545b').trim();
    pal = { accent: accent, rgb: hexToRgb(accent).join(', '), text: text, line: line, dark: root.getAttribute('data-theme') !== 'light' };
  }

  var SEG = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }
  function utc8Parts(date) {
    var d = new Date(date.getTime() + 8 * 3600000);
    return { h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds() };
  }
  function formatTime(date) {
    var p = utc8Parts(date);
    return pad2(p.h) + ':' + pad2(p.m) + ':' + pad2(p.s);
  }
  function layoutGlyphs(text) {
    var chars = text.split(''), widths = [], total = 0, i;
    for (i = 0; i < chars.length; i++) {
      var w = chars[i] === ':' ? COLON_W : DIGIT_W;
      widths.push(w); total += w;
    }
    total += Math.max(0, chars.length - 1) * DIGIT_GAP;
    var x = CX - total / 2, out = [];
    for (i = 0; i < chars.length; i++) {
      out.push({ ch: chars[i], x: x, w: widths[i] });
      x += widths[i] + DIGIT_GAP;
    }
    return out;
  }
  function drawDigits(c, glyphs, color, glowRgb) {
    c.save();
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = 7.4;
    c.lineCap = 'square';
    if (glowRgb) { c.shadowColor = 'rgba(' + glowRgb + ',0.38)'; c.shadowBlur = 10; }
    for (var i = 0; i < glyphs.length; i++) {
      var g = glyphs[i];
      if (g.ch === ':') {
        var cxp = g.x + COLON_W / 2;
        c.beginPath();
        c.rect(cxp - 3.5, CLOCK_TOP + 17, 7, 7);
        c.rect(cxp - 3.5, CLOCK_TOP + 40, 7, 7);
        c.fill();
        continue;
      }
      var on = SEG[g.ch] || '';
      var ox = g.x, oy = CLOCK_TOP;
      var L = ox + 4, R = ox + 36, x1 = ox + 8, x2 = ox + 32;
      var T = oy + 4, M = oy + 32, B = oy + 60;
      if (g.ch === '1') {
        var bx = ox + 24;
        c.beginPath();
        c.moveTo(bx, T);
        c.lineTo(bx, B);
        c.moveTo(bx, T);
        c.lineTo(bx - 8, T + 8);
        c.stroke();
        continue;
      }
      c.beginPath();
      if (on.indexOf('a') >= 0) { c.moveTo(x1, T); c.lineTo(x2, T); }
      if (on.indexOf('b') >= 0) { c.moveTo(R, T); c.lineTo(R, M); }
      if (on.indexOf('c') >= 0) { c.moveTo(R, M); c.lineTo(R, B); }
      if (on.indexOf('d') >= 0) { c.moveTo(x1, B); c.lineTo(x2, B); }
      if (on.indexOf('e') >= 0) { c.moveTo(L, M); c.lineTo(L, B); }
      if (on.indexOf('f') >= 0) { c.moveTo(L, T); c.lineTo(L, M); }
      if (on.indexOf('g') >= 0) { c.moveTo(x1, M); c.lineTo(x2, M); }
      c.stroke();
    }
    c.restore();
  }
  function buildMask(text) {
    maskCtx.clearRect(0, 0, W, H);
    var glyphs = layoutGlyphs(text);
    drawDigits(maskCtx, glyphs, '#ffffff', null);
    var data = maskCtx.getImageData(0, 0, W, H).data;
    var cols = [], secCols = [], minCols = [];
    var minX = 1e9, maxX = 0, i, y;
    var digits = [];
    for (i = 0; i < glyphs.length; i++) {
      if (glyphs[i].ch !== ':') {
        digits.push(glyphs[i]);
        minX = Math.min(minX, glyphs[i].x);
        maxX = Math.max(maxX, glyphs[i].x + DIGIT_W);
      }
    }
    var minRange = null, secRange = null;
    if (digits.length >= 6) {
      var mUnit = digits[digits.length - 3];
      var sA = digits[digits.length - 2], sB = digits[digits.length - 1];
      minRange = [mUnit.x, mUnit.x + DIGIT_W - 1];
      secRange = [sA.x, sB.x + DIGIT_W - 1];
    }
    for (var x = Math.floor(minX) - 2; x <= Math.ceil(maxX) + 2; x++) {
      for (y = Math.floor(CLOCK_TOP) - 2; y < CLOCK_TOP + DIGIT_H + 8; y++) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        if (data[(y * W + x) * 4 + 3] > 60) {
          var col = { x: x, y: y };
          cols.push(col);
          if (minRange && x >= minRange[0] && x <= minRange[1]) minCols.push(col);
          if (secRange && x >= secRange[0] && x <= secRange[1]) secCols.push(col);
          break;
        }
      }
    }
    state.glyphs = glyphs;
    state.maskData = data;
    state.topCols = cols;
    state.minuteCols = minCols;
    state.secondCols = secCols;
  }
  function hitMask(x, y) {
    var ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H || !state.maskData) return false;
    return state.maskData[(iy * W + ix) * 4 + 3] > 60;
  }

  function drawHole(c, cy, phase, ts) {
    var breath = 0.5 + 0.5 * Math.sin((ts || 0) / 1600 + phase);
    c.save();
    c.translate(SAND_CX, cy);
    c.save();
    c.scale(1, HOLE_RY / HOLE_RX);
    var g = c.createRadialGradient(0, 0, HOLE_RX * 0.32, 0, 0, HOLE_RX * (1.6 + breath * 0.12));
    g.addColorStop(0, 'rgba(' + pal.rgb + ',' + (0.23 + breath * 0.05).toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(' + pal.rgb + ',0.09)');
    g.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, HOLE_RX * 1.9, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.save();
    c.rotate(-0.16 + Math.sin((ts || 0) / 5200 + phase) * 0.025);
    c.strokeStyle = 'rgba(' + pal.rgb + ',0.30)';
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(0, 0, HOLE_RX * 1.15, HOLE_RY * 1.72, 0, 0, Math.PI * 2);
    c.stroke();
    var a = (ts || 0) / 4200 + phase;
    c.fillStyle = 'rgba(' + pal.rgb + ',0.85)';
    c.beginPath();
    c.arc(Math.cos(a) * HOLE_RX * 1.15, Math.sin(a) * HOLE_RY * 1.72, 2.1, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.save();
    c.rotate(0.14 - Math.sin((ts || 0) / 6100 + phase) * 0.02);
    c.strokeStyle = 'rgba(' + pal.rgb + ',0.16)';
    c.beginPath();
    c.ellipse(0, 0, HOLE_RX * 1.28, HOLE_RY * 1.95, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(' + pal.rgb + ',0.52)';
    c.lineWidth = 1.25;
    c.beginPath();
    c.ellipse(0, 0, HOLE_RX + 2.5, HOLE_RY + 2.5, 0, 0, Math.PI * 2);
    c.stroke();
    var g2 = c.createRadialGradient(-HOLE_RX * 0.18, -HOLE_RY * 0.22, HOLE_RX * 0.06, 0, 0, HOLE_RX);
    g2.addColorStop(0, '#ffffff');
    g2.addColorStop(0.55, '#ffffff');
    g2.addColorStop(0.82, pal.dark ? '#f4ffe4' : '#e9fcff');
    g2.addColorStop(1, pal.dark ? '#dbffb5' : '#bff3ff');
    c.save();
    c.shadowColor = 'rgba(' + pal.rgb + ',0.78)';
    c.shadowBlur = 24 + breath * 8;
    c.fillStyle = g2;
    c.beginPath();
    c.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 0.8;
    c.beginPath();
    c.ellipse(0, 0, HOLE_RX - 3.5, HOLE_RY - 3.5, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  function sandTopY() {
    return SAND_FULL_Y + (SAND_LOW_Y - SAND_FULL_Y) * state.level;
  }
  function halfAt(y) {
    return Math.max(0, TRI_HALF * (TRI_APEX - y) / (TRI_APEX - TRI_TOP));
  }
  function buildGrains() {
    state.grains = [];
    var grainCount = state.small ? 125 : 170;
    for (var i = 0; i < grainCount; i++) {
      var y = TRI_TOP + 12 + Math.random() * (TRI_APEX - TRI_TOP - 16);
      var hw = Math.max(0, halfAt(y) - 3);
      state.grains.push({
        x: SAND_CX + (Math.random() * 2 - 1) * hw,
        y: y,
        r: 0.45 + Math.random() * 0.95,
        o: (0.18 + Math.random() * 0.42).toFixed(2)
      });
    }
  }
  function drawTriangle() {
    var topY = sandTopY();
    var hw = Math.max(1, halfAt(topY));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(SAND_CX - TRI_HALF, TRI_TOP);
    ctx.lineTo(SAND_CX, TRI_APEX);
    ctx.lineTo(SAND_CX + TRI_HALF, TRI_TOP);
    ctx.closePath();
    ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.018)' : 'rgba(23,43,50,0.02)';
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(SAND_CX - hw, topY);
    ctx.quadraticCurveTo(SAND_CX, topY + SAND_DIP * 2, SAND_CX + hw, topY);
    ctx.lineTo(SAND_CX, TRI_APEX - 1);
    ctx.closePath();
    ctx.clip();
    var g = ctx.createLinearGradient(0, topY, 0, TRI_APEX);
    g.addColorStop(0, 'rgba(' + pal.rgb + ',0.38)');
    g.addColorStop(0.55, 'rgba(' + pal.rgb + ',0.24)');
    g.addColorStop(1, 'rgba(' + pal.rgb + ',0.52)');
    ctx.fillStyle = g;
    ctx.fillRect(SAND_CX - TRI_HALF, TRI_TOP, TRI_HALF * 2, TRI_APEX - TRI_TOP + 2);
    for (var i = 0; i < state.grains.length; i++) {
      var q = state.grains[i];
      ctx.fillStyle = 'rgba(' + pal.rgb + ',' + q.o + ')';
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(SAND_CX - hw, topY);
    ctx.quadraticCurveTo(SAND_CX, topY + SAND_DIP * 2, SAND_CX + hw, topY);
    ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.58)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(SAND_CX - TRI_HALF, TRI_TOP);
    ctx.lineTo(SAND_CX, TRI_APEX);
    ctx.lineTo(SAND_CX + TRI_HALF, TRI_TOP);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    var gl = ctx.createRadialGradient(SAND_CX, TRI_APEX - 4, 0, SAND_CX, TRI_APEX - 4, 16);
    gl.addColorStop(0, 'rgba(' + pal.rgb + ',0.28)');
    gl.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(SAND_CX, TRI_APEX - 4, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function spawnTop() {
    state.topP.push({
      x: SAND_CX + (Math.random() - 0.5) * 18,
      y: TOP_Y + HOLE_RY + 1,
      vx: (Math.random() - 0.5) * 7,
      vy: 26 + Math.random() * 26,
      r: 0.7 + Math.random() * 0.9,
      o: 0.35 + Math.random() * 0.35
    });
    if (state.topP.length > 60) state.topP.shift();
  }
  function emitGrain(group) {
    var cols = group === 'minute' ? state.minuteCols : state.secondCols;
    if (!cols.length) cols = state.topCols;
    if (!cols.length) return;
    var col = cols[Math.floor(Math.random() * cols.length)];
    var x0 = SAND_CX + (Math.random() - 0.5) * 2.0;
    var y0 = TRI_APEX + 1;
    var v0 = 22 + Math.random() * 12;
    var delta = Math.max(8, col.y - y0);
    var t = (-v0 + Math.sqrt(v0 * v0 + 2 * GRAVITY * delta)) / GRAVITY;
    var vx = (col.x - x0) / Math.max(t, 0.08);
    state.streamP.push({
      x: x0, y: y0, vx: vx, vy: v0,
      r: 1.15 + Math.random() * 0.55,
      o: 0.72 + Math.random() * 0.26,
      group: group
    });
    if (state.streamP.length > 24) state.streamP.shift();
  }
  function addContact(x, y, group) {
    state.contacts++;
    if (group === 'minute') state.minuteContacts++; else state.secondContacts++;
    canvas.dataset.contacts = String(state.contacts);
    canvas.dataset.secondContacts = String(state.secondContacts);
    canvas.dataset.minuteContacts = String(state.minuteContacts);
    state.sparks.push({ x: x, y: y, life: 0.45, ttl: 0.45, r: 6 + Math.random() * 6 });
    state.settled.push({
      x: x + (Math.random() - 0.5) * 4,
      y: y - 1.3,
      r: 1 + Math.random() * 1.0,
      life: 1.0 + Math.random() * 1.1,
      ttl: 2.1,
      vx: (Math.random() - 0.5) * 7
    });
    if (Math.random() < 0.6) {
      state.settled.push({
        x: x + (Math.random() - 0.5) * 7,
        y: y - 1.0,
        r: 0.8 + Math.random() * 0.8,
        life: 0.8 + Math.random() * 0.8,
        ttl: 1.6,
        vx: (Math.random() - 0.5) * 10
      });
    }
    if (state.settled.length > 44) state.settled.shift();
  }
  function updateSim(dt) {
    if (state.phase === 'drain') {
      state.level += dt / 60;
      if (state.level >= 1) { state.level = 1; state.phase = 'refill'; }
    } else {
      state.level -= dt / 5;
      if (state.level <= 0) { state.level = 0; state.phase = 'drain'; }
    }
    var inRate = state.phase === 'refill' ? 24 : (state.level > 0.45 ? 2.5 : 4);
    if (state.small) inRate *= 0.7;
    state.topAcc += inRate * dt;
    while (state.topAcc >= 1) { state.topAcc -= 1; spawnTop(); }
    var top = state.topP, i, p;
    var sTop = sandTopY();
    var sHalf = Math.max(1, halfAt(sTop));
    for (i = top.length - 1; i >= 0; i--) {
      p = top[i];
      p.vy += 90 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      var edge = sTop + SAND_DIP * Math.max(0, 1 - Math.pow((p.x - SAND_CX) / sHalf, 2));
      if (p.y >= edge) {
        state.surfaceSparks.push({ x: p.x, y: edge, life: 0.28, ttl: 0.28 });
        top.splice(i, 1);
      }
    }
    if (state.surfaceSparks.length > 30) state.surfaceSparks.splice(0, state.surfaceSparks.length - 30);
    for (i = state.streamP.length - 1; i >= 0; i--) {
      p = state.streamP[i];
      var steps = Math.max(1, Math.min(10, Math.ceil(Math.abs(p.vy * dt) / 2)));
      var sdt = dt / steps;
      var dead = false;
      for (var s = 0; s < steps; s++) {
        p.vy += GRAVITY * sdt;
        var nx = p.x + p.vx * sdt;
        var ny = p.y + p.vy * sdt;
        if (ny >= CLOCK_TOP - 3 && ny <= CLOCK_TOP + DIGIT_H + 3 && hitMask(nx, ny)) {
          addContact(nx, ny, p.group);
          dead = true;
          break;
        }
        if (ny >= BOTTOM_Y - HOLE_RY + 2 && ny <= BOTTOM_Y + HOLE_RY && Math.abs(nx - SAND_CX) <= HOLE_RX - 8) {
          state.absorbs.push({ x: nx, y: ny, life: 0.36, ttl: 0.36 });
          dead = true;
          break;
        }
        p.x = nx;
        p.y = ny;
        if (p.y > H + 10) { dead = true; break; }
      }
      if (dead) state.streamP.splice(i, 1);
    }
    if (state.absorbs.length > 12) state.absorbs.splice(0, state.absorbs.length - 12);
    for (i = state.sparks.length - 1; i >= 0; i--) {
      state.sparks[i].life -= dt;
      if (state.sparks[i].life <= 0) state.sparks.splice(i, 1);
    }
    for (i = state.settled.length - 1; i >= 0; i--) {
      var st = state.settled[i];
      st.life -= dt;
      st.x += st.vx * dt;
      st.vx *= 0.93;
      if (st.life <= 0) state.settled.splice(i, 1);
    }
    for (i = state.absorbs.length - 1; i >= 0; i--) {
      state.absorbs[i].life -= dt;
      if (state.absorbs[i].life <= 0) state.absorbs.splice(i, 1);
    }
    for (i = state.surfaceSparks.length - 1; i >= 0; i--) {
      state.surfaceSparks[i].life -= dt;
      if (state.surfaceSparks[i].life <= 0) state.surfaceSparks.splice(i, 1);
    }
  }
  function drawTopStream() {
    var arr = state.topP;
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i];
      var len = Math.min(7, 2.5 + p.vy * 0.035);
      var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
      ctx.strokeStyle = 'rgba(' + pal.rgb + ',' + (p.o * 0.55).toFixed(3) + ')';
      ctx.lineWidth = p.r * 0.95;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - (p.vx / sp) * len, p.y - (p.vy / sp) * len);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(' + pal.rgb + ',' + p.o.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawSurfaceSparks() {
    var arr = state.surfaceSparks;
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i], k = Math.max(0, s.life / s.ttl);
      ctx.fillStyle = 'rgba(' + pal.rgb + ',' + (k * 0.55).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 1, 1.2 + (1 - k) * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawStream() {
    for (var i = 0; i < state.streamP.length; i++) {
      var p = state.streamP[i];
      var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
      var len = 4.5 + Math.min(8, sp * 0.035);
      ctx.strokeStyle = 'rgba(' + pal.rgb + ',' + (p.o * 0.5).toFixed(3) + ')';
      ctx.lineWidth = p.r * 1.05;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - (p.vx / sp) * len, p.y - (p.vy / sp) * len);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(' + pal.rgb + ',' + p.o.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawAbsorbs() {
    for (var i = 0; i < state.absorbs.length; i++) {
      var a = state.absorbs[i], k = Math.max(0, a.life / a.ttl);
      ctx.strokeStyle = 'rgba(' + pal.rgb + ',' + (k * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(a.x, BOTTOM_Y - 4, 4 + (1 - k) * 10, 2 + (1 - k) * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  function drawSparks() {
    for (var i = 0; i < state.sparks.length; i++) {
      var s = state.sparks[i];
      var k = Math.max(0, s.life / s.ttl);
      var r = s.r * (0.55 + (1 - k) * 0.95);
      var g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
      g.addColorStop(0, 'rgba(' + pal.rgb + ',' + (k * 0.6).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawSettled() {
    for (var i = 0; i < state.settled.length; i++) {
      var s = state.settled[i];
      var k = Math.min(1, s.life / (s.ttl * 0.45));
      ctx.fillStyle = 'rgba(' + pal.rgb + ',' + (k * 0.88).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawReducedStream() {
    var cols = state.secondCols.length ? state.secondCols : state.topCols;
    if (!cols.length) return;
    var step = Math.max(1, Math.floor(cols.length / 8));
    for (var i = 0; i < cols.length; i += step) {
      var c = cols[i];
      ctx.fillStyle = 'rgba(' + pal.rgb + ',0.78)';
      ctx.beginPath();
      ctx.arc(c.x, c.y - 1.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(' + pal.rgb + ',0.5)';
      for (var k = 0; k < 3; k++) {
        var f = 0.3 + k * 0.24;
        ctx.beginPath();
        ctx.arc(SAND_CX + (c.x - SAND_CX) * f, TRI_APEX + (c.y - TRI_APEX) * f * f, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function drawFrame(ts) {
    ctx.clearRect(0, 0, W, H);
    drawHole(ctx, TOP_Y, 0, ts || 0);
    drawHole(ctx, BOTTOM_Y, 1.4, ts || 0);
    drawTriangle();
    if (!state.reduce) {
      drawTopStream();
      drawSurfaceSparks();
      drawStream();
      drawAbsorbs();
      drawSparks();
    }
    drawDigits(ctx, state.glyphs, pal.text, pal.rgb);
    if (state.reduce) drawReducedStream();
    else drawSettled();
  }
  function syncClock(force) {
    canvas.dataset.sandLevel = state.level.toFixed(2);
    canvas.dataset.phase = state.phase;
    var now = new Date();
    var p = utc8Parts(now);
    var sec = p.h * 3600 + p.m * 60 + p.s;
    if (!force && sec === state.lastSec) return;
    var first = state.lastSec < 0;
    state.lastSec = sec;
    var text = formatTime(now);
    var hm = pad2(p.h) + ':' + pad2(p.m);
    state.lastMinute = hm;
    var changed = text !== state.timeText;
    state.timeText = text;
    canvas.dataset.seconds = String(sec);
    canvas.dataset.time = text;
    canvas.dataset.hm = hm;
    canvas.dataset.utc8 = text;
    canvas.setAttribute('aria-label', '动态沙漏时钟，UTC+8 当前时间 ' + p.h + ' 时 ' + p.m + ' 分 ' + p.s + ' 秒');
    if (changed) buildMask(text);
    if (changed && state.reduce) drawFrame(0);
    if (!force && !first && !state.reduce) {
      emitGrain('second');
      if (p.s === 59) emitGrain('minute');
    }
  }
  function tick(ts) {
    if (!state.running || document.hidden) return;
    state.raf = requestAnimationFrame(tick);
    if (!state.lastTs) state.lastTs = ts;
    var dt = Math.min((ts - state.lastTs) / 1000, 0.05);
    if (dt <= 0) return;
    state.lastTs = ts;
    updateSim(dt);
    drawFrame(ts);
  }
  function startLoop() {
    if (state.running || state.reduce) return;
    state.running = true;
    state.lastTs = 0;
    state.raf = requestAnimationFrame(tick);
  }
  function stopLoop() {
    state.running = false;
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }
  function setupCanvas() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * state.dpr);
    canvas.height = Math.round(H * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }
  try { localStorage.removeItem('001oh-hg-start'); } catch (e) {}
  state.small = window.innerWidth <= 640;
  state.reduce = !!(reduceMq && reduceMq.matches);
  refreshPalette();
  setupCanvas();
  buildGrains();
  buildMask('00:00:00');
  canvas.dataset.contacts = '0';
  canvas.dataset.secondContacts = '0';
  canvas.dataset.minuteContacts = '0';
  syncClock(true);
  if (state.reduce) drawFrame(0);
  else startLoop();
  setInterval(function () { syncClock(false); }, 200);

  window.addEventListener('themechange', function () {
    refreshPalette();
    if (state.reduce) drawFrame(0);
  });
  if (reduceMq) {
    var onReduce = function () {
      var next = !!reduceMq.matches;
      if (next === state.reduce) return;
      state.reduce = next;
      if (next) {
        stopLoop();
        drawFrame(0);
      } else {
        state.lastTs = 0;
        startLoop();
      }
    };
    if (reduceMq.addEventListener) reduceMq.addEventListener('change', onReduce);
    else if (reduceMq.addListener) reduceMq.addListener(onReduce);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopLoop();
    else {
      syncClock(true);
      if (!state.reduce) startLoop();
    }
  });
  window.addEventListener('resize', function () {
    var ns = window.innerWidth <= 640;
    if (ns !== state.small) { state.small = ns; buildGrains(); }
    var d = Math.min(window.devicePixelRatio || 1, 2);
    if (d !== state.dpr) {
      setupCanvas();
      if (state.reduce) drawFrame(0);
    }
  }, { passive: true });
})();
