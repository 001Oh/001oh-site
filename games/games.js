
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var activeGame = 'g2048';

  /* ---------------- Tabs ---------------- */
  var tabs = document.querySelectorAll('.tab');
  var games = document.querySelectorAll('.game');
  for (var ti = 0; ti < tabs.length; ti++) {
    tabs[ti].addEventListener('click', function () {
      switchGame(this.getAttribute('data-game'));
    });
  }
  function switchGame(id) {
    activeGame = id;
    if (window.history && history.replaceState) {
      try { history.replaceState(null, '', id === 'g2048' ? '#play-2048' : '#play-' + id); } catch (e) {}
    }
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-game') === id);
    for (var j = 0; j < games.length; j++) games[j].classList.toggle('active', games[j].id === id);
    if (id === 'snake') Snake.activate(); else Snake.deactivate();
  }

  /* ================= 2048 ================= */
  var G = { grid: [], score: 0, best: 0, won: false, over: false, blocked: false };
  try { G.best = parseInt(localStorage.getItem('best2048') || '0', 10) || 0; } catch (e) { G.best = 0; }
  var boardEl = $('board2048');
  var tiles2048 = [];
  for (var i = 0; i < 16; i++) {
    var d = document.createElement('div');
    d.className = 'tile';
    boardEl.appendChild(d);
    tiles2048.push(d);
  }
  var score2048El = $('score2048'), best2048El = $('best2048');
  var over2048 = $('over2048'), over2048Title = $('over2048Title'), over2048Text = $('over2048Text'), again2048 = $('again2048');
  var overlay2048Cb = null;
  again2048.addEventListener('click', function () { if (overlay2048Cb) overlay2048Cb(); });

  function hideOverlay2048() { over2048.classList.add('hidden'); G.blocked = false; overlay2048Cb = null; }
  function showOverlay2048(title, text, btn, cb) {
    over2048Title.textContent = title;
    over2048Text.textContent = text;
    again2048.textContent = btn;
    overlay2048Cb = cb;
    G.blocked = true;
    over2048.classList.remove('hidden');
  }
  function empty2048() {
    G.grid = [];
    for (var r = 0; r < 4; r++) G.grid.push([0, 0, 0, 0]);
  }
  function spawn2048() {
    var empty = [];
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) if (G.grid[r][c] === 0) empty.push([r, c]);
    if (!empty.length) return [];
    var p = empty[Math.floor(Math.random() * empty.length)];
    G.grid[p[0]][p[1]] = Math.random() < 0.9 ? 2 : 4;
    return [p[0] * 4 + p[1]];
  }
  function render2048(newIdx) {
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 4; c++) {
        var idx = r * 4 + c, v = G.grid[r][c], el = tiles2048[idx];
        el.textContent = v ? String(v) : '';
        if (v) el.setAttribute('data-v', v > 2048 ? 'big' : String(v));
        else el.removeAttribute('data-v');
        el.classList.remove('pop');
        if (newIdx && newIdx.indexOf(idx) !== -1) {
          void el.offsetWidth;
          el.classList.add('pop');
        }
      }
    }
    score2048El.textContent = String(G.score);
    best2048El.textContent = String(G.best);
  }
  function slideLine(line) {
    var a = line.filter(function (v) { return v; });
    var out = [], gained = 0;
    for (var i = 0; i < a.length; i++) {
      if (i + 1 < a.length && a[i] === a[i + 1]) {
        out.push(a[i] * 2);
        gained += a[i] * 2;
        i++;
      } else out.push(a[i]);
    }
    while (out.length < 4) out.push(0);
    return { out: out, gained: gained };
  }
  function hasMoves2048() {
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 4; c++) {
        var v = G.grid[r][c];
        if (v === 0) return true;
        if (r + 1 < 4 && G.grid[r + 1][c] === v) return true;
        if (c + 1 < 4 && G.grid[r][c + 1] === v) return true;
      }
    }
    return false;
  }
  function linesFor2048(dir) {
    var lines = [], i;
    if (dir === 'left' || dir === 'right') {
      for (i = 0; i < 4; i++) {
        lines.push(dir === 'left'
          ? [[i, 0], [i, 1], [i, 2], [i, 3]]
          : [[i, 3], [i, 2], [i, 1], [i, 0]]);
      }
    } else {
      for (i = 0; i < 4; i++) {
        lines.push(dir === 'up'
          ? [[0, i], [1, i], [2, i], [3, i]]
          : [[3, i], [2, i], [1, i], [0, i]]);
      }
    }
    return lines;
  }
  function move2048(dir) {
    if (G.over || G.blocked) return;
    var lines = linesFor2048(dir), moved = false, gained = 0;
    for (var l = 0; l < lines.length; l++) {
      var line = lines[l];
      var vals = line.map(function (rc) { return G.grid[rc[0]][rc[1]]; });
      var res = slideLine(vals);
      for (var k = 0; k < 4; k++) {
        var r = line[k][0], c = line[k][1];
        if (G.grid[r][c] !== res.out[k]) moved = true;
        G.grid[r][c] = res.out[k];
      }
      gained += res.gained;
    }
    if (!moved) return;
    G.score += gained;
    if (G.score > G.best) {
      G.best = G.score;
      try { localStorage.setItem('best2048', String(G.best)); } catch (e) {}
    }
    var newIdx = spawn2048();
    render2048(newIdx);
    var has2048 = false;
    for (var r2 = 0; r2 < 4; r2++) for (var c2 = 0; c2 < 4; c2++) if (G.grid[r2][c2] >= 2048) has2048 = true;
    if (!G.won && has2048) {
      G.won = true;
      showOverlay2048('🎉 2048 达成喵！', '点击继续挑战更高分，或者重开一局。', '继续挑战', function () { hideOverlay2048(); });
      return;
    }
    if (!hasMoves2048()) {
      G.over = true;
      showOverlay2048('喵呜，没位置了', '本局得分 ' + G.score + ' 分。最高 ' + G.best + ' 分。', '再来一局', function () { new2048(); });
    }
  }
  function new2048() {
    empty2048();
    G.score = 0; G.won = false; G.over = false;
    hideOverlay2048();
    spawn2048(); spawn2048();
    render2048();
  }
  $('restart2048').addEventListener('click', function () { new2048(); boardEl.focus(); });
  var dpad2048 = document.querySelectorAll('[data-dir]');
  for (var d2 = 0; d2 < dpad2048.length; d2++) {
    dpad2048[d2].addEventListener('click', function () { move2048(this.getAttribute('data-dir')); });
  }
  var t2048Start = null;
  boardEl.addEventListener('pointerdown', function (e) { t2048Start = { x: e.clientX, y: e.clientY }; });
  boardEl.addEventListener('pointerup', function (e) {
    if (!t2048Start) return;
    var dx = e.clientX - t2048Start.x, dy = e.clientY - t2048Start.y;
    t2048Start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    move2048(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  new2048();

  /* ================= Snake ================= */
  var Snake = (function () {
    var canvas = $('snakeCanvas');
    var ctx = canvas.getContext('2d');
    var N = 20, CELL = canvas.width / N;
    var scoreEl = $('scoreSnake'), bestEl = $('bestSnake');
    var overEl = $('overSnake'), overText = $('overSnakeText'), againBtn = $('againSnake');
    var pauseBtn = $('pauseSnake');
    var st = { snake: [], dir: { x: 1, y: 0 }, queue: [], food: { x: 15, y: 10 }, score: 0, best: 0, state: 'idle', speed: 150, last: 0, raf: 0, active: false };
    try { st.best = parseInt(localStorage.getItem('bestSnake') || '0', 10) || 0; } catch (e) { st.best = 0; }

    function roundRect(x, y, w, h, r) {
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function updateScores() { scoreEl.textContent = String(st.score); bestEl.textContent = String(st.best); }
    function placeFood() {
      var empty = [];
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var occupied = false;
        for (var i = 0; i < st.snake.length; i++) if (st.snake[i].x === x && st.snake[i].y === y) { occupied = true; break; }
        if (!occupied) empty.push({ x: x, y: y });
      }
      if (empty.length) st.food = empty[Math.floor(Math.random() * empty.length)];
    }
    function themeVar(name, fallback) {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    }
    function draw() {
      var W = canvas.width;
      var dark = document.documentElement.getAttribute('data-theme') !== 'light';
      var bg = themeVar('--bg', '#101316');
      var line = themeVar('--line', '#303A40');
      var accent = themeVar('--accent', '#C5F467');
      var text = themeVar('--text', '#E8F0F2');
      ctx.clearRect(0, 0, W, W);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, W);
      ctx.strokeStyle = line;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      for (var i = 1; i < N; i++) {
        ctx.beginPath(); ctx.moveTo(i * CELL + .5, 0); ctx.lineTo(i * CELL + .5, W); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * CELL + .5); ctx.lineTo(W, i * CELL + .5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // food
      var fx = (st.food.x + .5) * CELL, fy = (st.food.y + .5) * CELL;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(fx, fy, CELL * .28, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = text;
      ctx.beginPath(); ctx.arc(fx, fy, CELL * .1, 0, Math.PI * 2); ctx.fill();
      // snake
      for (var s = st.snake.length - 1; s >= 0; s--) {
        var seg = st.snake[s];
        var pad = 2;
        ctx.fillStyle = accent;
        ctx.globalAlpha = s === 0 ? 1 : Math.max(0.34, 0.82 - Math.min(s, 16) * 0.035);
        roundRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (st.snake.length) {
        var h = st.snake[0];
        var hx = (h.x + .5) * CELL, hy = (h.y + .5) * CELL;
        var ex = st.dir.x * CELL * .15, ey = st.dir.y * CELL * .15;
        var px = -st.dir.y * CELL * .17, py = st.dir.x * CELL * .17;
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(hx + ex + px, hy + ey + py, CELL * .075, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(hx + ex - px, hy + ey - py, CELL * .075, 0, Math.PI * 2); ctx.fill();
      }
      if (st.state === 'paused') {
        ctx.fillStyle = dark ? 'rgba(16,19,22,.72)' : 'rgba(244,250,251,.82)';
        ctx.fillRect(0, 0, W, W);
        ctx.fillStyle = text;
        ctx.font = '700 30px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('暂停中 · 按空格继续', W / 2, W / 2);
      }
    }
    function tick(ts) {
      if (!st.active) return;
      st.raf = requestAnimationFrame(tick);
      if (st.state !== 'running') return;
      if (!st.last) st.last = ts;
      if (ts - st.last >= st.speed) {
        st.last = ts;
        step();
        draw();
      }
    }
    function step() {
      if (st.queue.length) {
        var nd = st.queue.shift();
        if (!(nd.x === -st.dir.x && nd.y === -st.dir.y)) st.dir = nd;
      }
      var head = { x: st.snake[0].x + st.dir.x, y: st.snake[0].y + st.dir.y };
      var hitWall = head.x < 0 || head.x >= N || head.y < 0 || head.y >= N;
      var hitSelf = false;
      for (var i = 0; i < st.snake.length; i++) if (st.snake[i].x === head.x && st.snake[i].y === head.y) { hitSelf = true; break; }
      if (hitWall || hitSelf) { gameOver(); return; }
      st.snake.unshift(head);
      if (head.x === st.food.x && head.y === st.food.y) {
        st.score++;
        if (st.score > st.best) {
          st.best = st.score;
          try { localStorage.setItem('bestSnake', String(st.best)); } catch (e) {}
        }
        st.speed = Math.max(80, 150 - st.score * 4);
        updateScores();
        placeFood();
      } else {
        st.snake.pop();
      }
    }
    function gameOver() {
      st.state = 'over';
      draw();
      overText.textContent = '本局吃了 ' + st.score + ' 口，最高 ' + st.best + ' 分。';
      overEl.classList.remove('hidden');
      pauseBtn.textContent = '暂停';
    }
    function newGame() {
      st.snake = [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }];
      st.dir = { x: 1, y: 0 };
      st.queue = [];
      st.score = 0;
      st.speed = 150;
      st.state = 'running';
      st.last = 0;
      overEl.classList.add('hidden');
      pauseBtn.textContent = '暂停';
      placeFood();
      updateScores();
      draw();
    }
    function setDir(dx, dy) {
      if (st.state === 'over' || st.state === 'idle') return;
      if (st.state === 'paused') { st.state = 'running'; pauseBtn.textContent = '暂停'; st.last = 0; }
      var ref = st.queue.length ? st.queue[st.queue.length - 1] : st.dir;
      if (dx === -ref.x && dy === -ref.y) return;
      if (dx === ref.x && dy === ref.y) return;
      if (st.queue.length < 2) st.queue.push({ x: dx, y: dy });
    }
    function togglePause() {
      if (st.state === 'running') { st.state = 'paused'; pauseBtn.textContent = '继续'; draw(); }
      else if (st.state === 'paused') { st.state = 'running'; pauseBtn.textContent = '暂停'; st.last = 0; draw(); }
    }
    againBtn.addEventListener('click', function () { newGame(); });
    $('restartSnake').addEventListener('click', function () { newGame(); });
    pauseBtn.addEventListener('click', function () { togglePause(); });
    var sBtns = document.querySelectorAll('[data-sdir]');
    for (var k = 0; k < sBtns.length; k++) {
      sBtns[k].addEventListener('click', function () {
        var d = this.getAttribute('data-sdir');
        if (d === 'up') setDir(0, -1);
        else if (d === 'down') setDir(0, 1);
        else if (d === 'left') setDir(-1, 0);
        else setDir(1, 0);
      });
    }
    var sw = null;
    canvas.addEventListener('pointerdown', function (e) { sw = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', function (e) {
      if (!sw) return;
      var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      sw = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      if (Math.abs(dx) > Math.abs(dy)) setDir(dx > 0 ? 1 : -1, 0);
      else setDir(0, dy > 0 ? 1 : -1);
    });
    function activate() {
      st.active = true;
      cancelAnimationFrame(st.raf);
      if (st.state === 'idle' || st.state === 'over') newGame();
      else if (st.state === 'paused') { st.state = 'running'; pauseBtn.textContent = '暂停'; }
      st.last = 0;
      draw();
      st.raf = requestAnimationFrame(tick);
    }
    function deactivate() {
      st.active = false;
      cancelAnimationFrame(st.raf);
      if (st.state === 'running') { st.state = 'paused'; pauseBtn.textContent = '继续'; }
    }
    window.addEventListener('themechange', function () { draw(); });
    draw();
    return {
      activate: activate,
      deactivate: deactivate,
      setDir: setDir,
      togglePause: togglePause,
      isActive: function () { return st.active; }
    };
  })();

  /* ================= Memory ================= */
  var MEM_EMOJIS = ['🐱', '🐟', '🐾', '🧶', '🐶', '🐰', '🦊', '🐼'];
  var memGrid = $('memoryGrid'), memMovesEl = $('memMoves'), memPairsEl = $('memPairs'), memBestEl = $('memBest');
  var memWin = $('memoryWin'), memWinText = $('memoryWinText');
  var mem = { first: null, lock: false, moves: 0, matched: 0, best: 0, timer: null };
  try { mem.best = parseInt(localStorage.getItem('bestMemory') || '0', 10) || 0; } catch (e) { mem.best = 0; }
  function updateMemStatus() {
    memMovesEl.textContent = String(mem.moves);
    memPairsEl.textContent = mem.matched + ' / ' + MEM_EMOJIS.length;
    memBestEl.textContent = mem.best ? String(mem.best) : '-';
  }
  function flipMemory(btn) {
    if (mem.lock || btn.classList.contains('flipped') || btn.classList.contains('matched')) return;
    btn.classList.add('flipped');
    if (!mem.first) { mem.first = btn; return; }
    var a = mem.first, b = btn;
    mem.first = null;
    mem.moves++;
    updateMemStatus();
    if (a.getAttribute('data-emo') === b.getAttribute('data-emo')) {
      a.classList.add('matched');
      b.classList.add('matched');
      mem.matched++;
      updateMemStatus();
      if (mem.matched === MEM_EMOJIS.length) {
        if (!mem.best || mem.moves < mem.best) {
          mem.best = mem.moves;
          try { localStorage.setItem('bestMemory', String(mem.best)); } catch (e) {}
        }
        updateMemStatus();
        memWinText.textContent = '🎉 全部配对成功喵！你用了 ' + mem.moves + ' 步。';
        memWin.classList.remove('hidden');
      }
    } else {
      mem.lock = true;
      setTimeout(function () {
        a.classList.remove('flipped');
        b.classList.remove('flipped');
        mem.lock = false;
      }, 780);
    }
  }
  function newMemory() {
    if (mem.timer) { clearTimeout(mem.timer); mem.timer = null; }
    mem.first = null; mem.lock = false; mem.moves = 0; mem.matched = 0;
    memWin.classList.add('hidden');
    var deck = MEM_EMOJIS.concat(MEM_EMOJIS);
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    memGrid.innerHTML = '';
    for (var k = 0; k < deck.length; k++) {
      (function (emo) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mcard';
        btn.setAttribute('data-emo', emo);
        btn.setAttribute('aria-label', '翻开卡片');
        var inner = document.createElement('span');
        inner.className = 'mcard-inner';
        var front = document.createElement('span');
        front.className = 'mcard-face mcard-front';
        front.textContent = '?';
        var back = document.createElement('span');
        back.className = 'mcard-face mcard-back';
        back.textContent = emo;
        inner.appendChild(front);
        inner.appendChild(back);
        btn.appendChild(inner);
        btn.addEventListener('click', function () { flipMemory(btn); });
        memGrid.appendChild(btn);
      })(deck[k]);
    }
    updateMemStatus();
  }
  $('restartMemory').addEventListener('click', newMemory);
  $('againMemory').addEventListener('click', newMemory);
  newMemory();

  /* ---------------- Deep link hash ---------------- */
  var startGame = location.hash === '#play-snake' ? 'snake' : (location.hash === '#play-memory' ? 'memory' : 'g2048');
  if (startGame !== 'g2048') { switchGame(startGame); }
  else { try { history.replaceState(null, '', '#play-2048'); } catch (e) {} }

  /* ================= Keyboard ================= */
  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (activeGame === 'g2048') {
      var map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
      if (map[k]) { e.preventDefault(); move2048(map[k]); }
    } else if (activeGame === 'snake') {
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); Snake.setDir(0, -1); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); Snake.setDir(0, 1); }
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); Snake.setDir(-1, 0); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); Snake.setDir(1, 0); }
      else if (k === ' ' || k === 'Spacebar') { e.preventDefault(); Snake.togglePause(); }
    }
  });
})();
