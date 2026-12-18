// Main Game Controller for 3RDCLIPS — Color Gravity Puzzle

(() => {
  const appEl = document.getElementById("app");
  const canvas = document.getElementById("game-canvas");
  const renderer = new AnimeRenderer(canvas);

  const menuOverlay = document.getElementById("menu-overlay");
  const playHud = document.getElementById("play-hud");
  const winOverlay = document.getElementById("win-overlay");

  const btnPlay = document.getElementById("btn-play");
  const btnRecord = document.getElementById("btn-record");
  const btnExport = document.getElementById("btn-export");
  const btnSoundMenu = document.getElementById("btn-sound-menu");
  const btnSoundHud = document.getElementById("btn-sound-hud");
  const btnBackMenu = document.getElementById("btn-back-menu");
  const btnUndo = document.getElementById("btn-undo");
  const btnRestart = document.getElementById("btn-restart");
  const btnNextLevel = document.getElementById("btn-next-level");
  const btnWinMenu = document.getElementById("btn-win-menu");

  const hudLevel = document.getElementById("hud-level");
  const hudMaxLevel = document.getElementById("hud-max-level");
  const hudMoves = document.getElementById("hud-moves");
  const winTitle = document.getElementById("win-title");
  const winSubtitle = document.getElementById("win-subtitle");

  const LOOP_DURATION = 45.0;
  const IRIS_START = 41.5;
  const IRIS_DURATION = 3.5; // 41.5 -> 45.0 (closed at 43.25)

  let mode = "menu"; // "menu" | "play" | "recording"
  let currentLevelIdx = 0;
  let world = new PuzzleWorld(PLAY_LEVELS[0].grid);
  let undoStack = [];
  let winShown = false;

  // Deterministic recording state
  let recTime = 0;
  let recTimelineIdx = 0;
  let recResetDone = false;
  let recAccumulator = 0;
  const FIXED_DT = 1 / 60;

  let lastFrameMs = performance.now();
  let bgTime = 0;

  hudMaxLevel.textContent = String(PLAY_LEVELS.length);

  function updateSoundButtons() {
    const label = window.soundEngine.enabled ? "SOUND: ON" : "SOUND: OFF";
    btnSoundMenu.textContent = label;
    btnSoundHud.textContent = label;
  }

  function setMode(newMode) {
    mode = newMode;
    appEl.classList.remove("mode-menu", "mode-play", "mode-recording");
    appEl.classList.add(`mode-${newMode}`);

    if (newMode === "menu") {
      canvas.width = 1200;
      canvas.height = 800;
      menuOverlay.classList.remove("hidden");
      playHud.classList.add("hidden");
      winOverlay.classList.add("hidden");
      world = new PuzzleWorld(PLAY_LEVELS[0].grid);
    } else if (newMode === "play") {
      canvas.width = 1200;
      canvas.height = 800;
      menuOverlay.classList.add("hidden");
      playHud.classList.remove("hidden");
      winOverlay.classList.add("hidden");
      loadPlayLevel(currentLevelIdx);
    } else if (newMode === "recording") {
      canvas.width = 1080;
      canvas.height = 1920;
      menuOverlay.classList.add("hidden");
      playHud.classList.add("hidden");
      winOverlay.classList.add("hidden");
      startRecordingSequence();
    }
  }

  function loadPlayLevel(idx) {
    currentLevelIdx = idx;
    const lvl = PLAY_LEVELS[idx];
    world = new PuzzleWorld(lvl.grid);
    undoStack = [];
    winShown = false;
    winOverlay.classList.add("hidden");
    hudLevel.textContent = String(idx + 1);
    hudMoves.textContent = "0";
  }

  function startRecordingSequence() {
    world = new PuzzleWorld(RECORDING_BOARD);
    recTime = 0;
    recTimelineIdx = 0;
    recResetDone = false;
    recAccumulator = 0;
  }

  function attemptPlayMove(dx, dy) {
    if (mode !== "play" || world.won || world.isBusy()) return;
    const snap = world.cloneState();
    if (world.tryMove(dx, dy, window.soundEngine)) {
      undoStack.push(snap);
      hudMoves.textContent = String(world.moves);
    }
  }

  function undoPlayMove() {
    if (mode !== "play" || undoStack.length === 0 || world.isBusy()) return;
    const snap = undoStack.pop();
    world.restoreState(snap);
    winShown = false;
    winOverlay.classList.add("hidden");
    hudMoves.textContent = String(world.moves);
  }

  // Button Events
  btnPlay.addEventListener("click", () => {
    window.soundEngine.startBGM();
    currentLevelIdx = 0;
    setMode("play");
  });

  btnRecord.addEventListener("click", () => {
    window.soundEngine.startBGM();
    setMode("recording");
  });

  function startVideoExport(uploadUrl = null, durationMs = 45050) {
    window.soundEngine.startBGM();
    setMode("recording");

    const videoStream = canvas.captureStream(60);
    const audioStream = window.soundEngine.getAudioStream();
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
    const mimeType = mimeOptions.find(m => MediaRecorder.isTypeSupported(m)) || "video/webm";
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
        setMode("menu");
      }
    };

    // Wait 100ms for first frame, then record for exact duration
    recorder.start(250);
    setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, durationMs);
  }

  if (btnExport) {
    btnExport.addEventListener("click", () => {
      btnExport.textContent = "RECORDING 45s VIDEO... PLEASE WAIT";
      btnExport.disabled = true;
      startVideoExport(null);
    });
  }

  btnSoundMenu.addEventListener("click", () => {
    window.soundEngine.init();
    window.soundEngine.toggle();
    updateSoundButtons();
  });

  btnSoundHud.addEventListener("click", () => {
    window.soundEngine.init();
    window.soundEngine.toggle();
    updateSoundButtons();
  });

  btnBackMenu.addEventListener("click", () => setMode("menu"));
  btnWinMenu.addEventListener("click", () => setMode("menu"));
  btnUndo.addEventListener("click", undoPlayMove);
  btnRestart.addEventListener("click", () => loadPlayLevel(currentLevelIdx));

  btnNextLevel.addEventListener("click", () => {
    if (currentLevelIdx + 1 < PLAY_LEVELS.length) {
      loadPlayLevel(currentLevelIdx + 1);
    } else {
      loadPlayLevel(0);
    }
  });

  // Keyboard Controls
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (mode !== "menu") setMode("menu");
      return;
    }
    if (mode !== "play") return;

    const k = e.key.toLowerCase();
    if (k === "arrowup" || k === "w") { e.preventDefault(); attemptPlayMove(0, -1); }
    else if (k === "arrowdown" || k === "s") { e.preventDefault(); attemptPlayMove(0, 1); }
    else if (k === "arrowleft" || k === "a") { e.preventDefault(); attemptPlayMove(-1, 0); }
    else if (k === "arrowright" || k === "d") { e.preventDefault(); attemptPlayMove(1, 0); }
    else if (k === "r") { loadPlayLevel(currentLevelIdx); }
    else if (k === "z") { undoPlayMove(); }
  });

  // Click / Tap adjacent tile in Play Mode
  canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "play" || world.won || world.isBusy()) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;

    const padX = canvas.width * 0.10;
    const padY = canvas.height * 0.14;
    const tileSize = Math.floor(Math.min((canvas.width - padX * 2) / world.cols, (canvas.height - padY * 2) / world.rows));
    const originX = Math.floor((canvas.width - tileSize * world.cols) / 2);
    const originY = Math.floor((canvas.height - tileSize * world.rows) / 2);

    const gx = Math.floor((cx - originX) / tileSize);
    const gy = Math.floor((cy - originY) / tileSize);

    const dx = gx - world.player.x;
    const dy = gy - world.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      attemptPlayMove(dx, dy);
    }
  });

  function stepRecording(dt) {
    recTime += dt;
    if (recTime >= LOOP_DURATION) {
      recTime -= LOOP_DURATION;
      recTimelineIdx = 0;
      recResetDone = false;
      // Ensure exact t=0 state
      if (!world || world.moves > 0) {
        world = new PuzzleWorld(RECORDING_BOARD);
      }
    }

    // Trigger scripted moves at exact timestamps
    while (recTimelineIdx < RECORDING_TIMELINE.length && recTime >= RECORDING_TIMELINE[recTimelineIdx].t) {
      const step = RECORDING_TIMELINE[recTimelineIdx];
      world.tryMove(step.dx, step.dy, window.soundEngine);
      recTimelineIdx++;
    }

    // Reset board behind closed iris at t = 43.25s
    if (recTime >= IRIS_START + IRIS_DURATION * 0.5 && !recResetDone) {
      world = new PuzzleWorld(RECORDING_BOARD);
      recResetDone = true;
    }

    world.update(dt, window.soundEngine);
  }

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
      renderer.render(world, recTime, LOOP_DURATION, irisProgress);
    } else {
      bgTime += rawDt;
      world.update(rawDt, window.soundEngine);
      renderer.render(world, bgTime, LOOP_DURATION, 0);

      if (mode === "play" && world.won && !winShown && !world.isBusy()) {
        winShown = true;
        if (currentLevelIdx + 1 >= PLAY_LEVELS.length) {
          winTitle.textContent = "ALL STAGES CLEAR!";
          winSubtitle.textContent = "You mastered Color Gravity!";
          btnNextLevel.textContent = "PLAY AGAIN";
        } else {
          winTitle.textContent = "STAGE CLEAR!";
          winSubtitle.textContent = `Completed in ${world.moves} moves!`;
          btnNextLevel.textContent = "NEXT LEVEL";
        }
        winOverlay.classList.remove("hidden");
      }
    }

    requestAnimationFrame(loop);
  }

  // Expose deterministic verification hook for automated testing
  window.__TEST_GAME__ = {
    verifyAllLevels() {
      const solutions = [
        [[1,0],[1,0],[1,0],[1,0]], // Level 1: R,R,R,R
        [[1,0],[1,0],[0,1],[0,1],[1,0],[-1,0],[0,-1],[0,-1],[1,0],[1,0]], // Level 2
        [[1,0],[1,0],[1,0],[1,0]], // Level 3
        [[1,0],[1,0],[1,0],[1,0],[1,0]], // Level 4
        [[1,0],[1,0],[-1,0],[0,1],[0,1],[1,0],[1,0],[1,0],[1,0],[1,0]] // Level 5
      ];
      return PLAY_LEVELS.map((lvl, idx) => {
        const w = new PuzzleWorld(lvl.grid);
        for (const [dx, dy] of solutions[idx]) {
          const ok = w.tryMove(dx, dy, null);
          if (!ok) return { level: idx + 1, ok: false, error: `Invalid move at (${w.player.x},${w.player.y}) + (${dx},${dy})` };
          for (let i = 0; i < 60; i++) w.update(1 / 60, null);
        }
        return { level: idx + 1, ok: w.won, moves: w.moves };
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
    }
  };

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
