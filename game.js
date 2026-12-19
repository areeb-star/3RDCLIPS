// Main Game Controller for 3RDCLIPS — Color Gravity Puzzle
// v2: 20 stages, move limits, gold coins, a money economy, a power shop and fail/revive flow.

(() => {
  const $ = (id) => document.getElementById(id);
  const appEl = $("app");
  const canvas = $("game-canvas");
  const renderer = new AnimeRenderer(canvas);
  const store = window.SaveStore;
  const sfx = window.soundEngine;
  store.load();
  sfx.enabled = store.get().sound;

  const el = {
    menu: $("menu-overlay"), levels: $("levels-overlay"), shop: $("shop-overlay"),
    win: $("win-overlay"), fail: $("fail-overlay"),
    topUi: $("top-ui"), hud: $("play-hud"), powerBar: $("power-bar"), toast: $("toast"), levelHint: $("level-hint"),
    levelGrid: $("level-grid"), shopList: $("shop-list")
  };
  const btn = (id) => $(id);

  const LOOP_DURATION = 45.0;
  const IRIS_START = 41.5;
  const IRIS_DURATION = 3.5; // 41.5 -> 45.0 (closed at 43.25)
  const FIXED_DT = 1 / 60;
  const EXTRA_MOVES = 5;
  const MAX_STARS = PLAY_LEVELS.length * 3;

  let mode = "menu"; // "menu" | "play" | "recording"
  let currentLevelIdx = 0;
  let world = new PuzzleWorld(PLAY_LEVELS[0].grid);
  let undoStack = [];
  let winShown = false;
  let failShown = false;
  let failReason = "limit";
  let moveLimit = 0;
  let freeUndos = 1;
  let levelCoinTotal = 0;
  let armed = null; // null | "leap" | "bridge"
  let hint = null;
  let stuckWarned = false;
  let shopReturn = null;
  let hudKey = "";
  let toastTimer = null;

  // Deterministic recording state
  let recTime = 0;
  let recTimelineIdx = 0;
  let recResetDone = false;
  let recAccumulator = 0;

  let lastFrameMs = performance.now();
  let bgTime = 0;

  $("hud-max-level").textContent = String(PLAY_LEVELS.length);
  $("menu-max-stars").textContent = String(MAX_STARS);

  // ---------- tiny helpers ----------
  const show = (e) => e.classList.remove("hidden");
  const hide = (e) => e.classList.add("hidden");
  const isHidden = (e) => e.classList.contains("hidden");
  const uiBlocked = () => [el.menu, el.levels, el.shop, el.win, el.fail].some((e) => !isHidden(e));

  function toast(msg, ms = 2600) {
    el.toast.textContent = msg;
    show(el.toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hide(el.toast), ms);
  }

  function countCoins(w) {
    let n = 0;
    for (const row of w.grid) for (const t of row) if (t && t.coin) n++;
    return n;
  }

  function movesLeft() { return moveLimit - world.moves; }

  // ---------- wallet / HUD refresh ----------
  function refreshWallet() {
    const d = store.get();
    document.querySelectorAll(".wallet-coins").forEach((n) => (n.textContent = String(d.coins)));
    $("menu-coins").textContent = String(d.coins);
    $("menu-stars").textContent = String(store.totalStars());
  }

  function powerCount(name) {
    const inv = store.get().inv;
    if (name === "rewind") return freeUndos + inv.rewind;
    return inv[name] || 0;
  }

  function refreshHud() {
    $("hud-moves").textContent = String(world.moves);
    $("hud-limit").textContent = String(moveLimit);
    $("hud-loot").textContent = String(world.coinsCollected);
    $("hud-moves-pill").classList.toggle("danger", mode === "play" && movesLeft() <= 2);
    document.querySelectorAll(".power-btn").forEach((b) => {
      const name = b.dataset.power;
      const n = powerCount(name);
      b.querySelector(".p-count").textContent = String(n);
      b.classList.toggle("empty", n <= 0);
      b.classList.toggle("armed", armed === name);
    });
    refreshWallet();
  }

  function updateSoundButtons() {
    const label = sfx.enabled ? "SOUND: ON" : "SOUND: OFF";
    $("btn-sound-menu").textContent = label;
    $("btn-sound-hud").textContent = label;
  }

  // ---------- responsive canvas & safe insets ----------
  const canvasWrap = $("canvas-wrap");
  let cachedDpr = 1;

  function syncCanvasSize() {
    if (mode === "recording") {
      cachedDpr = 1;
      if (canvas.width !== 1080) canvas.width = 1080;
      if (canvas.height !== 1920) canvas.height = 1920;
      return;
    }
    cachedDpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(320, canvasWrap.clientWidth || window.innerWidth);
    const cssH = Math.max(320, canvasWrap.clientHeight || window.innerHeight);
    const targetW = Math.round(cssW * cachedDpr);
    const targetH = Math.round(cssH * cachedDpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
  }

  function currentSafeInsets() {
    if (mode === "recording") return null;
    const W = canvas.width;
    const H = canvas.height;
    const padSide = Math.max(12 * cachedDpr, W * 0.04);
    let top = Math.max(16 * cachedDpr, H * 0.06);
    let bottom = Math.max(16 * cachedDpr, H * 0.06);

    if (mode === "play") {
      const rect = canvas.getBoundingClientRect();
      if (rect.height > 0) {
        const scaleY = H / rect.height;
        if (!isHidden(el.topUi)) {
          const topRect = el.topUi.getBoundingClientRect();
          top = Math.max(top, (topRect.bottom - rect.top + 10) * scaleY);
        }
        if (!isHidden(el.powerBar)) {
          const botRect = el.powerBar.getBoundingClientRect();
          bottom = Math.max(bottom, (rect.bottom - botRect.top + 10) * scaleY);
        }
      }
    }
    return { top, bottom, left: padSide, right: padSide };
  }

  window.addEventListener("resize", syncCanvasSize);
  window.addEventListener("orientationchange", () => setTimeout(syncCanvasSize, 80));

  // ---------- screens ----------
  function setMode(newMode) {
    mode = newMode;
    appEl.classList.remove("mode-menu", "mode-play", "mode-recording");
    appEl.classList.add(`mode-${newMode}`);
    [el.levels, el.shop, el.win, el.fail, el.topUi, el.hud, el.powerBar, el.toast, el.levelHint].forEach(hide);
    armed = null;
    hint = null;

    if (newMode === "menu") {
      syncCanvasSize();
      show(el.menu);
      world = new PuzzleWorld(PLAY_LEVELS[0].grid);
      refreshWallet();
    } else if (newMode === "play") {
      hide(el.menu);
      show(el.topUi);
      show(el.hud);
      show(el.powerBar);
      syncCanvasSize();
      loadPlayLevel(currentLevelIdx);
    } else if (newMode === "recording") {
      syncCanvasSize();
      hide(el.menu);
      startRecordingSequence();
    }
  }

  function openLevels() {
    mode = "menu";
    appEl.classList.remove("mode-play", "mode-recording");
    appEl.classList.add("mode-menu");
    syncCanvasSize();
    [el.menu, el.shop, el.win, el.fail, el.topUi, el.hud, el.powerBar, el.toast, el.levelHint].forEach(hide);
    buildLevelGrid();
    refreshWallet();
    show(el.levels);
  }

  function buildLevelGrid() {
    el.levelGrid.innerHTML = "";
    PLAY_LEVELS.forEach((lvl, i) => {
      const b = document.createElement("button");
      const unlocked = store.isUnlocked(i);
      const stars = store.stars(i);
      b.className = "level-btn" + (!unlocked ? " locked" : "") + (store.isCleared(i) ? " cleared" : "") + (stars === 3 ? " perfect" : "");
      b.title = unlocked ? `${lvl.name} — par ${lvl.par}` : "Locked: clear the previous stage";
      const num = document.createElement("span");
      num.textContent = unlocked ? String(i + 1) : "🔒";
      const st = document.createElement("span");
      st.className = "lv-stars";
      st.textContent = unlocked ? "★".repeat(stars) + "☆".repeat(3 - stars) : "";
      b.appendChild(num);
      b.appendChild(st);
      b.addEventListener("click", () => {
        sfx.init();
        sfx.startBGM();
        if (!unlocked) { sfx.playDeny(); return; }
        currentLevelIdx = i;
        setMode("play");
      });
      el.levelGrid.appendChild(b);
    });
  }

  // ---------- shop ----------
  function buildShop() {
    const d = store.get();
    el.shopList.innerHTML = "";
    SHOP_ITEMS.forEach((item) => {
      const row = document.createElement("div");
      row.className = "shop-item";
      const owned = d.inv[item.id] || 0;
      row.innerHTML =
        `<div class="shop-icon">${item.icon}</div>` +
        `<div class="shop-info"><div class="shop-name">${item.name}<span class="owned">OWNED ${owned}</span></div>` +
        `<div class="shop-desc">${item.desc}</div></div>`;
      const b = document.createElement("button");
      b.className = "btn buy-btn" + (d.coins < item.price ? " disabled" : "");
      b.innerHTML = `<span class="coin-dot"></span>${item.price}`;
      b.addEventListener("click", () => {
        sfx.init();
        if (store.buy(item.id)) {
          sfx.playBuy();
        } else {
          sfx.playDeny();
        }
        buildShop();
        refreshWallet();
        refreshHud();
      });
      row.appendChild(b);
      el.shopList.appendChild(row);
    });
  }

  function openShop(from) {
    shopReturn = from;
    [el.menu, el.levels, el.win, el.fail].forEach((e) => { e.dataset.wasOpen = isHidden(e) ? "0" : "1"; hide(e); });
    buildShop();
    refreshWallet();
    show(el.shop);
  }

  function closeShop() {
    hide(el.shop);
    [el.menu, el.levels, el.win, el.fail].forEach((e) => { if (e.dataset.wasOpen === "1") show(e); e.dataset.wasOpen = "0"; });
    if (!isHidden(el.fail)) refreshFail();
    refreshWallet();
    refreshHud();
  }

  // ---------- level flow ----------
  function loadPlayLevel(idx) {
    currentLevelIdx = idx;
    const lvl = PLAY_LEVELS[idx];
    world = new PuzzleWorld(lvl.grid);
    undoStack = [];
    winShown = false;
    failShown = false;
    stuckWarned = false;
    armed = null;
    hint = null;
    moveLimit = lvl.par + lvl.slack;
    freeUndos = 1;
    levelCoinTotal = countCoins(world);
    hide(el.win);
    hide(el.fail);
    $("hud-level").textContent = String(idx + 1);
    el.levelHint.textContent = `${lvl.name} — ${lvl.hint}`;
    show(el.levelHint);
    refreshHud();
  }

  function attemptPlayMove(dx, dy) {
    if (mode !== "play" || world.won || world.isBusy() || failShown || uiBlocked()) return;
    if (armed === "leap") return doLeap(dx, dy);
    if (armed === "bridge") return doBridge(dx, dy);
    if (world.moves >= moveLimit) { showFail("limit"); return; }
    const snap = world.cloneState();
    if (world.tryMove(dx, dy, sfx)) {
      undoStack.push(snap);
      hint = null;
      refreshHud();
    }
  }

  function doLeap(dx, dy) {
    const inv = store.get().inv;
    if (inv.leap <= 0) { armed = null; toast("No Leaps left — buy more in the SHOP"); return; }
    if (world.moves >= moveLimit) { showFail("limit"); return; }
    const snap = world.cloneState();
    if (world.tryMove(dx, dy, sfx, { leap: true })) {
      undoStack.push(snap);
      inv.leap--;
      store.persist();
      armed = null;
      hint = null;
      sfx.playPower();
      refreshHud();
    } else {
      sfx.playDeny();
      toast("Can't leap there — you need a tile two steps away (not a wall).");
    }
  }

  function doBridge(dx, dy) {
    const inv = store.get().inv;
    if (inv.bridge <= 0) { armed = null; toast("No Bridges left — buy more in the SHOP"); return; }
    if (world.placeBridge(dx, dy, sfx)) {
      inv.bridge--;
      store.persist();
      armed = null;
      hint = null;
      stuckWarned = false;
      refreshHud();
    } else {
      sfx.playDeny();
      toast("Pick an EMPTY gap right next to you.");
    }
  }

  function undoPlayMove() {
    if (mode !== "play" || world.isBusy() || world.won) return false;
    if (undoStack.length === 0) { toast("Nothing to rewind yet."); return false; }
    const inv = store.get().inv;
    if (freeUndos > 0) {
      freeUndos--;
    } else if (inv.rewind > 0) {
      inv.rewind--;
      store.persist();
    } else {
      sfx.playDeny();
      toast("No Rewinds left — buy more in the SHOP");
      return false;
    }
    world.restoreState(undoStack.pop());
    winShown = false;
    hint = null;
    stuckWarned = false;
    sfx.playPower();
    refreshHud();
    return true;
  }

  function restartLevel() { loadPlayLevel(currentLevelIdx); }

  // ---------- powers ----------
  function usePower(name) {
    if (mode !== "play" || uiBlocked() || world.won || failShown) return;
    const inv = store.get().inv;
    if (name === "rewind") { undoPlayMove(); return; }
    if (world.isBusy()) return;

    if (name === "hint") {
      if (inv.hint <= 0) { sfx.playDeny(); toast("No Hints left — buy more in the SHOP"); return; }
      const res = Solver.solve(world, { maxNodes: 200000 });
      if (!res.moves) {
        toast("No route exists from here! Rewind or restart. (Hint not used)");
        sfx.playDeny();
        return;
      }
      inv.hint--;
      store.persist();
      const [dx, dy] = res.moves[0];
      hint = { dx, dy };
      armed = null;
      sfx.playPower();
      const need = res.moves.length;
      toast(need > movesLeft()
        ? `Shortest route: ${need} hops — but only ${movesLeft()} moves left! Use +5 Moves.`
        : `Shortest route: ${need} more hop${need === 1 ? "" : "s"}. Follow the arrow!`, 3800);
      refreshHud();
    } else if (name === "moves") {
      if (inv.moves <= 0) { sfx.playDeny(); toast("No +5 Moves left — buy more in the SHOP"); return; }
      inv.moves--;
      moveLimit += EXTRA_MOVES;
      store.persist();
      stuckWarned = false;
      sfx.playPower();
      toast(`+${EXTRA_MOVES} moves!`);
      refreshHud();
    } else if (name === "leap" || name === "bridge") {
      if (inv[name] <= 0) { sfx.playDeny(); toast(`No ${name === "leap" ? "Leaps" : "Bridges"} left — buy more in the SHOP`); return; }
      armed = armed === name ? null : name;
      hint = null;
      if (armed) {
        toast(name === "leap"
          ? "LEAP ready: press a direction (or click a tile 2 away) to jump over anything."
          : "BRIDGE ready: press a direction (or click an empty gap beside you) to lay a tile.", 3600);
      }
      refreshHud();
    }
  }

  // ---------- fail / revive ----------
  function showFail(reason) {
    failShown = true;
    failReason = reason;
    armed = null;
    hint = null;
    sfx.playFail();
    $("fail-title").textContent = reason === "stuck" ? "NO WAY FORWARD!" : "OUT OF MOVES!";
    $("fail-subtitle").textContent = reason === "stuck"
      ? "Every neighbouring tile is a gap or a wall."
      : "You used all your hops. Spend a Chance to keep going!";
    refreshFail();
    show(el.fail);
  }

  function refreshFail() {
    const inv = store.get().inv;
    $("revive-count").textContent = String(inv.chance);
    btn("btn-revive").classList.toggle("disabled", inv.chance <= 0);
    const canRewind = undoStack.length > 0 && (freeUndos > 0 || inv.rewind > 0);
    btn("btn-fail-rewind").style.display = canRewind ? "" : "none";
  }

  function revive() {
    const inv = store.get().inv;
    if (inv.chance <= 0) { sfx.playDeny(); return; }
    inv.chance--;
    store.persist();
    moveLimit += EXTRA_MOVES;
    if (failReason === "stuck") {
      for (let n = 0; n < 3 && undoStack.length; n++) world.restoreState(undoStack.pop());
    }
    failShown = false;
    stuckWarned = false;
    hide(el.fail);
    sfx.playPower();
    toast(failReason === "stuck" ? "Revived! Rewound 3 moves and gained +5 moves." : "Revived! +5 moves.");
    refreshHud();
  }

  // ---------- win / rewards ----------
  function finishLevel() {
    const idx = currentLevelIdx;
    const lvl = PLAY_LEVELS[idx];
    const d = store.get();
    const prev = d.levels[String(idx)];
    const first = !prev;
    const moves = world.moves;
    const stars = moves <= lvl.par ? 3 : moves <= lvl.par + Math.ceil(lvl.slack / 2) ? 2 : 1;
    const gotAll = levelCoinTotal > 0 && world.coinsCollected >= levelCoinTotal;

    const rows = [];
    const base = 20 + idx * 4;
    if (first) rows.push([`Stage clear`, base]);
    else rows.push([`Replay bonus`, Math.round(base * 0.25)]);

    const starBonus = first ? stars * 8 : Math.max(0, stars - prev.stars) * 14;
    if (starBonus > 0) rows.push([first ? `Stars (${stars})` : `New best stars`, starBonus]);

    if (world.coinsCollected > 0) {
      const per = first ? COIN_VALUE : Math.floor(COIN_VALUE / 2);
      rows.push([`Gold coins ×${world.coinsCollected}`, world.coinsCollected * per]);
    }
    if (gotAll && !(prev && prev.allCoins)) rows.push([`Collector bonus`, 15]);

    let total = rows.reduce((a, r) => a + r[1], 0);
    if (d.inv.double > 0) {
      d.inv.double--;
      rows.push([`Double Coins ×2`, total]);
      total *= 2;
    }

    d.coins += total;
    d.levels[String(idx)] = {
      stars: Math.max(stars, prev ? prev.stars : 0),
      best: Math.min(moves, prev ? prev.best : 999),
      allCoins: gotAll || !!(prev && prev.allCoins)
    };
    store.persist();

    // UI
    const last = idx + 1 >= PLAY_LEVELS.length;
    $("win-title").textContent = last ? "ALL STAGES CLEAR!" : "STAGE CLEAR!";
    $("win-subtitle").textContent = `${moves} moves • par ${lvl.par}` + (stars === 3 ? " • PERFECT!" : "");
    btn("btn-next-level").textContent = last ? "BACK TO STAGES" : "NEXT STAGE";
    const starsEl = $("win-stars");
    starsEl.innerHTML = "★★★".split("").map(() => "<span>★</span>").join("");
    const spans = starsEl.querySelectorAll("span");
    for (let i = 0; i < stars; i++) {
      setTimeout(() => { spans[i].classList.add("on"); sfx.playStar(i * 2); }, 350 + i * 330);
    }
    $("win-rewards").innerHTML =
      rows.map((r) => `<div class="row"><span>${r[0]}</span><span>+${r[1]}</span></div>`).join("") +
      `<div class="row total"><span>MONEY EARNED</span><span>+${total}</span></div>`;
    refreshWallet();
    show(el.win);
  }

  // ---------- recording ----------
  function startRecordingSequence() {
    world = new PuzzleWorld(RECORDING_BOARD);
    recTime = 0;
    recTimelineIdx = 0;
    recResetDone = false;
    recAccumulator = 0;
  }

  function startVideoExport(uploadUrl = null, durationMs = 45050) {
    sfx.startBGM();
    setMode("recording");

    const videoStream = canvas.captureStream(60);
    const audioStream = sfx.getAudioStream();
    const tracks = [...videoStream.getVideoTracks()];
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
    const combined = new MediaStream(tracks);

    const mimeOptions = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    const mimeType = mimeOptions.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
    const recorder = new MediaRecorder(combined, {
      mimeType,
      videoBitsPerSecond: 10000000
    });

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: mimeType });
      if (uploadUrl) {
        try {
          await fetch(uploadUrl, { method: "POST", body: blob });
        } catch (err) {
          console.error("Upload failed:", err);
        }
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "3rdclips-color-gravity-45s.webm";
        a.click();
        btn("btn-export").textContent = "DOWNLOAD 45s VIDEO (.WEBM)";
        btn("btn-export").disabled = false;
        setMode("menu");
      }
    };

    recorder.start(250);
    setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, durationMs);
  }

  // ---------- button events ----------
  btn("btn-play").addEventListener("click", () => {
    sfx.startBGM();
    hide(el.menu);
    openLevels();
  });
  btn("btn-shop").addEventListener("click", () => { sfx.init(); sfx.startBGM(); openShop("menu"); });
  btn("btn-record").addEventListener("click", () => {
    sfx.startBGM();
    setMode("recording");
  });
  btn("btn-export").addEventListener("click", () => {
    btn("btn-export").textContent = "RECORDING 45s VIDEO... PLEASE WAIT";
    btn("btn-export").disabled = true;
    startVideoExport(null);
  });
  btn("btn-reset-save").addEventListener("click", () => {
    if (window.confirm("Erase all progress, money and powers?")) {
      store.reset();
      sfx.enabled = store.get().sound;
      refreshWallet();
      updateSoundButtons();
    }
  });

  function toggleSound() {
    sfx.init();
    sfx.toggle();
    store.get().sound = sfx.enabled;
    store.persist();
    updateSoundButtons();
  }
  btn("btn-sound-menu").addEventListener("click", toggleSound);
  btn("btn-sound-hud").addEventListener("click", toggleSound);

  btn("btn-levels-back").addEventListener("click", () => setMode("menu"));
  btn("btn-shop-back").addEventListener("click", closeShop);
  btn("btn-back-menu").addEventListener("click", () => setMode("menu"));
  btn("btn-restart").addEventListener("click", restartLevel);

  btn("btn-next-level").addEventListener("click", () => {
    if (currentLevelIdx + 1 < PLAY_LEVELS.length) {
      currentLevelIdx++;
      setMode("play");
    } else {
      openLevels();
    }
  });
  btn("btn-win-retry").addEventListener("click", restartLevel);
  btn("btn-win-shop").addEventListener("click", () => openShop("win"));
  btn("btn-win-levels").addEventListener("click", openLevels);

  btn("btn-revive").addEventListener("click", revive);
  btn("btn-fail-rewind").addEventListener("click", () => {
    if (undoPlayMove()) { failShown = false; hide(el.fail); }
  });
  btn("btn-fail-retry").addEventListener("click", restartLevel);
  btn("btn-fail-shop").addEventListener("click", () => openShop("fail"));
  btn("btn-fail-levels").addEventListener("click", openLevels);

  document.querySelectorAll(".power-btn").forEach((b) => {
    b.addEventListener("click", () => { sfx.init(); usePower(b.dataset.power); b.blur(); });
  });

  // ---------- keyboard ----------
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!isHidden(el.shop)) { closeShop(); return; }
      if (armed) { armed = null; refreshHud(); return; }
      if (!isHidden(el.levels)) { setMode("menu"); return; }
      if (mode === "play" && isHidden(el.win) && isHidden(el.fail)) { openLevels(); return; }
      if (mode !== "menu") setMode("menu");
      return;
    }
    if (mode !== "play" || uiBlocked()) return;

    const k = e.key.toLowerCase();
    if (k === "arrowup" || k === "w") { e.preventDefault(); attemptPlayMove(0, -1); }
    else if (k === "arrowdown" || k === "s") { e.preventDefault(); attemptPlayMove(0, 1); }
    else if (k === "arrowleft" || k === "a") { e.preventDefault(); attemptPlayMove(-1, 0); }
    else if (k === "arrowright" || k === "d") { e.preventDefault(); attemptPlayMove(1, 0); }
    else if (k === "r") { restartLevel(); }
    else if (k === "z" || k === "u") { usePower("rewind"); }
    else if (k === "h") { usePower("hint"); }
    else if (k === "m") { usePower("moves"); }
    else if (k === "l") { usePower("leap"); }
    else if (k === "b") { usePower("bridge"); }
  });

  // ---------- pointer (tap + swipe for mobile & desktop) ----------
  let activePointerId = null;
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeTriggered = false;
  const SWIPE_THRESHOLD_PX = 24;

  function handleBoardTap(clientX, clientY) {
    if (mode !== "play" || world.won || world.isBusy() || uiBlocked() || failShown) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = ((clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((clientY - rect.top) / rect.height) * canvas.height;
    const { tileSize, originX, originY } = renderer.getBoardLayout(world, currentSafeInsets());
    const gx = Math.floor((cx - originX) / tileSize);
    const gy = Math.floor((cy - originY) / tileSize);
    const dx = gx - world.player.x;
    const dy = gy - world.player.y;

    if (armed === "leap") {
      if ((Math.abs(dx) === 2 && dy === 0) || (Math.abs(dy) === 2 && dx === 0)) attemptPlayMove(Math.sign(dx), Math.sign(dy));
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) === 1) attemptPlayMove(dx, dy);
  }

  canvas.addEventListener("pointerdown", (e) => {
    sfx.init();
    if (mode !== "play" || world.won || world.isBusy() || uiBlocked() || failShown) return;
    activePointerId = e.pointerId;
    swipeStartX = e.clientX;
    swipeStartY = e.clientY;
    swipeTriggered = false;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointerId || swipeTriggered) return;
    if (mode !== "play" || world.won || world.isBusy() || uiBlocked() || failShown) return;
    const dx = e.clientX - swipeStartX;
    const dy = e.clientY - swipeStartY;
    if (Math.hypot(dx, dy) < SWIPE_THRESHOLD_PX) return;
    swipeTriggered = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      attemptPlayMove(dx > 0 ? 1 : -1, 0);
    } else {
      attemptPlayMove(0, dy > 0 ? 1 : -1);
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerId !== activePointerId) return;
    const wasSwipe = swipeTriggered;
    activePointerId = null;
    swipeTriggered = false;
    if (!wasSwipe) handleBoardTap(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointercancel", (e) => {
    if (e.pointerId === activePointerId) {
      activePointerId = null;
      swipeTriggered = false;
    }
  });

  // Unlock WebAudio on first gesture and pause cleanly when backgrounded on mobile
  const unlockAudioOnce = () => {
    if (sfx.enabled) sfx.init();
    window.removeEventListener("pointerdown", unlockAudioOnce);
    window.removeEventListener("keydown", unlockAudioOnce);
  };
  window.addEventListener("pointerdown", unlockAudioOnce, { passive: true });
  window.addEventListener("keydown", unlockAudioOnce, { passive: true });
  document.addEventListener("visibilitychange", () => {
    sfx.setPaused(document.hidden);
  });

  // ---------- recording step ----------
  function stepRecording(dt) {
    recTime += dt;
    if (recTime >= LOOP_DURATION) {
      recTime -= LOOP_DURATION;
      recTimelineIdx = 0;
      recResetDone = false;
      if (!world || world.moves > 0) {
        world = new PuzzleWorld(RECORDING_BOARD);
      }
    }

    while (recTimelineIdx < RECORDING_TIMELINE.length && recTime >= RECORDING_TIMELINE[recTimelineIdx].t) {
      const step = RECORDING_TIMELINE[recTimelineIdx];
      world.tryMove(step.dx, step.dy, sfx);
      recTimelineIdx++;
    }

    if (recTime >= IRIS_START + IRIS_DURATION * 0.5 && !recResetDone) {
      world = new PuzzleWorld(RECORDING_BOARD);
      recResetDone = true;
    }

    world.update(dt, sfx);
  }

  function armedTargets() {
    if (!armed || world.isBusy()) return null;
    const out = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (armed === "leap") {
        const x = world.player.x + dx * 2, y = world.player.y + dy * 2;
        if (world.inBounds(x, y) && world.grid[y][x] && world.grid[y][x].type !== TILE_TYPES.WALL) out.push({ x, y });
      } else {
        const x = world.player.x + dx, y = world.player.y + dy;
        if (world.inBounds(x, y) && !world.grid[y][x]) out.push({ x, y });
      }
    }
    return out;
  }

  // ---------- main loop ----------
  function loop(nowMs) {
    const rawDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    if (mode === "recording") {
      recAccumulator += rawDt;
      while (recAccumulator >= FIXED_DT) {
        stepRecording(FIXED_DT);
        recAccumulator -= FIXED_DT;
      }
      let irisProgress = 0;
      if (recTime >= IRIS_START) {
        irisProgress = Math.min(1, (recTime - IRIS_START) / IRIS_DURATION);
      }
      renderer.overlay = null;
      renderer.render(world, recTime, LOOP_DURATION, irisProgress);
    } else {
      bgTime += rawDt;
      world.update(rawDt, sfx);
      renderer.overlay = mode === "play" && !uiBlocked()
        ? { hint, targets: armedTargets(), targetColor: armed === "leap" ? "#fde047" : "#a7f3d0" }
        : null;
      renderer.render(world, bgTime, LOOP_DURATION, 0, currentSafeInsets());

      if (mode === "play" && !world.isBusy()) {
        if (world.won && !winShown) {
          winShown = true;
          finishLevel();
        } else if (!world.won && !failShown) {
          const inv = store.get().inv;
          if (world.moves >= moveLimit) {
            showFail("limit");
          } else if (!world.hasMoves()) {
            if (inv.leap + inv.bridge === 0) showFail("stuck");
            else if (!stuckWarned) {
              stuckWarned = true;
              toast("Dead end! Use LEAP / BRIDGE, REWIND, or restart.", 3600);
            }
          }
        }
      }
      const key = `${mode}|${world.moves}|${moveLimit}|${world.coinsCollected}|${armed}|${freeUndos}`;
      if (key !== hudKey) { hudKey = key; if (mode === "play") refreshHud(); }
    }

    requestAnimationFrame(loop);
  }

  // Expose deterministic verification hooks for automated testing
  window.__TEST_GAME__ = {
    verifyAllLevels() {
      return PLAY_LEVELS.map((lvl, idx) => {
        const sol = Solver.solve(new PuzzleWorld(lvl.grid), { maxNodes: 150000 });
        if (!sol.moves) return { level: idx + 1, ok: false, error: "no solution" };
        // Replay with real animated physics (60 fixed frames per move) to make sure it matches the instant solver
        const w = new PuzzleWorld(lvl.grid);
        for (const [dx, dy] of sol.moves) {
          if (!w.tryMove(dx, dy, null)) return { level: idx + 1, ok: false, error: `Invalid move at (${w.player.x},${w.player.y}) + (${dx},${dy})` };
          for (let i = 0; i < 60; i++) w.update(1 / 60, null);
        }
        return { level: idx + 1, ok: w.won && sol.moves.length === lvl.par, par: lvl.par, solved: sol.moves.length };
      });
    },
    verifyRecordingLoop() {
      const w0 = new PuzzleWorld(RECORDING_BOARD);
      const initialSnap = JSON.stringify(w0.cloneState());
      let w = new PuzzleWorld(RECORDING_BOARD);
      let idx = 0;
      let resetDone = false;
      for (let frame = 0; frame < 45 * 60; frame++) {
        const t = frame / 60;
        while (idx < RECORDING_TIMELINE.length && t >= RECORDING_TIMELINE[idx].t) {
          const s = RECORDING_TIMELINE[idx];
          const ok = w.tryMove(s.dx, s.dy, null);
          if (!ok) {
            return { ok: false, error: `Invalid recording move #${idx} at t=${t.toFixed(2)}s from (${w.player.x},${w.player.y}) delta (${s.dx},${s.dy})` };
          }
          idx++;
        }
        if (t >= IRIS_START + IRIS_DURATION * 0.5 && !resetDone) {
          w = new PuzzleWorld(RECORDING_BOARD);
          resetDone = true;
        }
        w.update(1 / 60, null);
      }
      const endSnap = JSON.stringify(w.cloneState());
      return {
        ok: initialSnap === endSnap && idx === RECORDING_TIMELINE.length,
        movesExecuted: idx,
        totalMoves: RECORDING_TIMELINE.length,
        exactLoopMatch: initialSnap === endSnap
      };
    },
    state() { return { mode, level: currentLevelIdx, moves: world.moves, limit: moveLimit, won: world.won, failShown, coins: store.get().coins, collected: world.coinsCollected }; }
  };

  updateSoundButtons();
  refreshWallet();
  setMode("menu");
  requestAnimationFrame(loop);

  if (window.location.search.includes("export=1")) {
    const params = new URLSearchParams(window.location.search);
    const uploadUrl = params.get("upload");
    const dur = parseInt(params.get("dur") || "45050", 10);
    startVideoExport(uploadUrl, dur);
  } else if (window.location.search.includes("test=1")) {
    const levelsRes = window.__TEST_GAME__.verifyAllLevels();
    const recRes = window.__TEST_GAME__.verifyRecordingLoop();
    const out = document.createElement("pre");
    out.id = "autotest-output";
    out.textContent = JSON.stringify({ levelsRes, recRes }, null, 2);
    document.body.appendChild(out);
  }
})();
