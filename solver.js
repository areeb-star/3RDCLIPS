// Breadth-first puzzle solver for 3RDCLIPS — Color Gravity Puzzle
// Used for: HINT power, level pars, and automated level verification.
// It drives the exact same PuzzleWorld physics as the game (via stepInstant), so it can't disagree with it.

const Solver = (() => {
  const CODE = {
    FLOOR: "f", BLUE: "b", PINK: "p", YELLOW: "y", WALL: "w",
    EXIT: "e", CRUMBLE: "x", PORTAL: "t"
  };
  const DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1]];

  function key(w, coinMode) {
    let s = w.player.x + "," + w.player.y + (coinMode ? "#" + w.coinsCollected : "") + "|";
    for (let y = 0; y < w.rows; y++) {
      for (let x = 0; x < w.cols; x++) {
        const t = w.grid[y][x];
        s += t ? CODE[t.type] + (t.link || "") + (coinMode && t.coin ? "*" : "") : ".";
      }
    }
    return s;
  }

  function makeWork(world) {
    return new PuzzleWorld(Array.from({ length: world.rows }, () => ".".repeat(world.cols)));
  }

  // Returns { moves: [[dx,dy],...], nodes } or { moves: null, nodes, exhausted }
  function solve(world, opts) {
    opts = opts || {};
    const maxNodes = opts.maxNodes || 60000;
    const coinMode = !!opts.coinMode;
    const needCoins = opts.needCoins || 0;

    const w = makeWork(world);
    const start = world.cloneState();
    if (start.won) return { moves: [], nodes: 1 };
    const baseCoins = start.coinsCollected || 0;

    const nodes = [{ snap: start, parent: -1, move: null }];
    const seen = new Set();
    w.restoreState(start);
    seen.add(key(w, coinMode));

    let head = 0;
    let bestDist = Infinity;
    const exit = findExit(world);

    while (head < nodes.length && nodes.length < maxNodes) {
      const n = nodes[head];
      for (const d of DIRS) {
        w.restoreState(n.snap);
        if (!w.stepInstant(d[0], d[1], false)) continue;
        if (w.won) {
          if (w.coinsCollected - baseCoins >= needCoins) {
            const moves = [d];
            let i = head;
            while (nodes[i].parent !== -1) { moves.push(nodes[i].move); i = nodes[i].parent; }
            moves.reverse();
            return { moves, nodes: nodes.length };
          }
          continue;
        }
        const k = key(w, coinMode);
        if (seen.has(k)) continue;
        seen.add(k);
        if (exit) {
          const dist = Math.abs(w.player.x - exit.x) + Math.abs(w.player.y - exit.y);
          if (dist < bestDist) bestDist = dist;
        }
        nodes.push({ snap: w.cloneState(), parent: head, move: d });
      }
      head++;
    }
    return { moves: null, nodes: nodes.length, exhausted: head >= nodes.length, bestDist };
  }

  function findExit(world) {
    for (let y = 0; y < world.rows; y++) {
      for (let x = 0; x < world.cols; x++) {
        const t = world.grid[y][x];
        if (t && t.type === TILE_TYPES.EXIT) return { x, y };
      }
    }
    return null;
  }

  // Replay a move list from the original ascii and report which mechanics actually changed the board
  function describe(ascii, moves) {
    const w = new PuzzleWorld(ascii);
    const used = { BLUE: 0, PINK: 0, YELLOW: 0, PORTAL: 0, CRUMBLE: 0 };
    const gridSig = () => key(w, false).split("|")[1];
    for (const [dx, dy] of moves) {
      const nx = w.player.x + dx, ny = w.player.y + dy;
      const arrive = w.grid[ny] && w.grid[ny][nx];
      const cur = w.grid[w.player.y][w.player.x];
      const before = gridSig();
      const px = w.player.x, py = w.player.y;
      if (!w.stepInstant(dx, dy, false)) return { ok: false, used };
      const after = gridSig();
      if (cur && cur.type === TILE_TYPES.CRUMBLE) used.CRUMBLE++;
      if (arrive && arrive.type === TILE_TYPES.PORTAL && (w.player.x !== nx || w.player.y !== ny)) used.PORTAL++;
      if (arrive && (arrive.type === TILE_TYPES.BLUE || arrive.type === TILE_TYPES.PINK || arrive.type === TILE_TYPES.YELLOW)) {
        if (before !== after) used[arrive.type]++;
      }
    }
    return { ok: w.won, used, moves: w.moves, coins: w.coinsCollected };
  }

  // Can the exit be reached by plain walking (ignoring every tile effect)?
  function staticReachable(ascii) {
    const w = new PuzzleWorld(ascii);
    const seen = new Set([w.player.x + "," + w.player.y]);
    const q = [[w.player.x, w.player.y]];
    while (q.length) {
      const [x, y] = q.shift();
      const t = w.grid[y][x];
      if (t && t.type === TILE_TYPES.EXIT) return true;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!w.canStepTo(nx, ny)) continue;
        const k = nx + "," + ny;
        if (seen.has(k)) continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    return false;
  }

  return { solve, describe, staticReachable, key, DIRS };
})();

window.Solver = Solver;
