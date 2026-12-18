// Deterministic Grid & Tile Physics Engine for 3RDCLIPS — Color Gravity Puzzle

const TILE_TYPES = {
  EMPTY: "EMPTY",
  FLOOR: "FLOOR",
  BLUE: "BLUE",
  PINK: "PINK",
  YELLOW: "YELLOW",
  WALL: "WALL",
  EXIT: "EXIT",
  CRUMBLE: "CRUMBLE",
  PORTAL: "PORTAL"
};

const CHAR_TO_TILE = {
  ".": TILE_TYPES.EMPTY,
  "#": TILE_TYPES.FLOOR,
  "S": TILE_TYPES.FLOOR,
  "B": TILE_TYPES.BLUE,
  "P": TILE_TYPES.PINK,
  "Y": TILE_TYPES.YELLOW,
  "W": TILE_TYPES.WALL,
  "E": TILE_TYPES.EXIT,
  "X": TILE_TYPES.CRUMBLE, // cracked tile: vanishes after you leave it
  "T": TILE_TYPES.PORTAL,  // portal pair A
  "U": TILE_TYPES.PORTAL   // portal pair B
};

// Lowercase letters (and C) = same tile but carrying a gold coin. "c"/"C" = plain floor + coin.
const COIN_CHARS = "cCbpyxtu";

class PuzzleWorld {
  constructor(asciiRows) {
    this.rows = asciiRows.length;
    this.cols = asciiRows[0].length;
    this.grid = [];
    this.nextTileId = 1;
    this.player = { x: 0, y: 0, fromX: 0, fromY: 0, hopT: 1, facing: 1, expression: "happy" };
    this.moves = 0;
    this.won = false;
    this.effects = []; // Visual anime rings, force lines, sparkles
    this.particles = [];
    this.tileAnimT = 1; // 0 -> 1 interpolation for moving tiles
    this.tileAnimDuration = 0.26;
    this.hopDuration = 0.16;
    this.pendingActivation = null;
    this.crumblePending = null;
    this.coinsCollected = 0;
    this.curHop = this.hopDuration;

    this._loadFromAscii(asciiRows);
  }

  _loadFromAscii(asciiRows) {
    this.grid = [];
    for (let y = 0; y < this.rows; y++) {
      const row = [];
      for (let x = 0; x < this.cols; x++) {
        let ch = asciiRows[y][x] || ".";
        let coin = false;
        if (COIN_CHARS.includes(ch)) {
          coin = true;
          ch = (ch === "c" || ch === "C") ? "#" : ch.toUpperCase();
        }
        const type = CHAR_TO_TILE[ch] || TILE_TYPES.EMPTY;
        if (ch === "S") {
          this.player.x = x;
          this.player.y = y;
          this.player.fromX = x;
          this.player.fromY = y;
        }
        if (type === TILE_TYPES.EMPTY) {
          row.push(null);
        } else {
          row.push({
            id: this.nextTileId++,
            type,
            x,
            y,
            fromX: x,
            fromY: y,
            pulse: 0,
            coin,
            link: type === TILE_TYPES.PORTAL ? ch : null,
            crumbling: false
          });
        }
      }
      this.grid.push(row);
    }
  }

  cloneState() {
    const gridCopy = this.grid.map(row =>
      row.map(t => (t ? { ...t } : null))
    );
    return {
      grid: gridCopy,
      player: { ...this.player },
      moves: this.moves,
      won: this.won,
      coinsCollected: this.coinsCollected
    };
  }

  restoreState(snap) {
    this.grid = snap.grid.map(row =>
      row.map(t => (t ? { ...t, fromX: t.x, fromY: t.y, pulse: 0, crumbling: false } : null))
    );
    this.player = { ...snap.player, fromX: snap.player.x, fromY: snap.player.y, hopT: 1 };
    this.moves = snap.moves;
    this.won = snap.won;
    this.coinsCollected = snap.coinsCollected || 0;
    this.tileAnimT = 1;
    this.pendingActivation = null;
    this.crumblePending = null;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
  }

  isBusy() {
    return this.player.hopT < 1 || this.tileAnimT < 1 || this.pendingActivation !== null;
  }

  canStepTo(x, y) {
    if (!this.inBounds(x, y)) return false;
    const tile = this.grid[y][x];
    if (!tile) return false; // Gap
    if (tile.type === TILE_TYPES.WALL) return false;
    return true;
  }

  hasMoves() {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (this.canStepTo(this.player.x + dx, this.player.y + dy)) return true;
    }
    return false;
  }

  // Attempt a player hop by (dx, dy). opts.leap = hop two tiles (power-up), over anything.
  tryMove(dx, dy, sound, opts) {
    if (this.won || this.isBusy()) return false;
    const leap = !!(opts && opts.leap);
    const dist = leap ? 2 : 1;
    const nx = this.player.x + dx * dist;
    const ny = this.player.y + dy * dist;
    if (!this.inBounds(nx, ny)) return false;

    const target = this.grid[ny][nx];
    if (!target || target.type === TILE_TYPES.WALL) {
      return false;
    }

    // Cracked tile crumbles once we leave it
    const cur = this.grid[this.player.y][this.player.x];
    if (cur && cur.type === TILE_TYPES.CRUMBLE) {
      cur.crumbling = true;
      this.crumblePending = { x: this.player.x, y: this.player.y };
    } else {
      this.crumblePending = null;
    }

    // Start hop
    this.player.fromX = this.player.x;
    this.player.fromY = this.player.y;
    this.player.x = nx;
    this.player.y = ny;
    this.player.hopT = 0;
    this.curHop = leap ? 0.26 : this.hopDuration;
    if (dx !== 0) this.player.facing = dx > 0 ? 1 : -1;
    this.moves++;
    this.pendingActivation = { x: nx, y: ny };

    if (sound) sound.playHop();
    return true;
  }

  // Power-up: lay a floor tile on an adjacent gap
  placeBridge(dx, dy, sound) {
    if (this.won || this.isBusy()) return false;
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    if (!this.inBounds(nx, ny) || this.grid[ny][nx]) return false;
    this.grid[ny][nx] = {
      id: this.nextTileId++, type: TILE_TYPES.FLOOR, x: nx, y: ny,
      fromX: nx, fromY: ny, pulse: 1, coin: false, link: null, crumbling: false
    };
    this.effects.push({ kind: "ring", x: nx, y: ny, color: "#a7f3d0", radius: 1.2, inward: false, t: 0, duration: 0.4 });
    this._spawnBurst(nx, ny, "#a7f3d0", 8);
    if (sound) sound.playPower();
    return true;
  }

  // Resolve a full move instantly (used by the solver / hints / tests)
  stepInstant(dx, dy, leap) {
    if (!this.tryMove(dx, dy, null, { leap: !!leap })) return false;
    this.player.hopT = 1;
    this._finishHop(null);
    this.tileAnimT = 1;
    this._resetTileFromPositions();
    this.effects.length = 0;
    this.particles.length = 0;
    return true;
  }

  _finishHop(sound) {
    if (this.crumblePending) {
      const { x, y } = this.crumblePending;
      this.crumblePending = null;
      const t = this.grid[y][x];
      if (t && t.type === TILE_TYPES.CRUMBLE) {
        this.grid[y][x] = null;
        this.effects.push({ kind: "ring", x, y, color: "#fdba74", radius: 1.0, inward: false, t: 0, duration: 0.35 });
        for (let i = 0; i < 8; i++) {
          this.particles.push({
            x, y, vx: (i % 4 - 1.5) * 0.9, vy: -1.4 - (i % 3) * 0.5, gravity: 7,
            color: "#fdba74", size: 5 + (i % 3), life: 0, maxLife: 0.6
          });
        }
        if (sound) sound.playCrumble();
      }
    }
    if (this.pendingActivation) {
      const { x, y } = this.pendingActivation;
      this.pendingActivation = null;
      this._activateTile(x, y, sound);
    }
  }

  update(dt, sound) {
    // Update player hop
    if (this.player.hopT < 1) {
      this.player.hopT = Math.min(1, this.player.hopT + dt / this.curHop);
      if (this.player.hopT >= 1) {
        this._finishHop(sound);
      }
    }

    // Update tile slide interpolation
    if (this.tileAnimT < 1) {
      this.tileAnimT = Math.min(1, this.tileAnimT + dt / this.tileAnimDuration);
      if (this.tileAnimT >= 1) {
        for (let y = 0; y < this.rows; y++) {
          for (let x = 0; x < this.cols; x++) {
            const t = this.grid[y][x];
            if (t) {
              t.fromX = t.x;
              t.fromY = t.y;
            }
          }
        }
      }
    }

    // Decay tile pulse
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const t = this.grid[y][x];
        if (t && t.pulse > 0) {
          t.pulse = Math.max(0, t.pulse - dt * 2.5);
        }
      }
    }

    // Update effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.t += dt / fx.duration;
      if (fx.t >= 1) this.effects.splice(i, 1);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }
  }

  _resetTileFromPositions() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const t = this.grid[y][x];
        if (t) {
          t.fromX = t.x;
          t.fromY = t.y;
        }
      }
    }
  }

  _activateTile(tx, ty, sound) {
    const tile = this.grid[ty][tx];
    if (!tile) return;

    tile.pulse = 1;

    if (tile.coin) this._collectCoin(tile, sound);

    if (tile.type === TILE_TYPES.EXIT) {
      this.won = true;
      this.player.expression = "excited";
      this.effects.push({ kind: "win", x: tx, y: ty, t: 0, duration: 0.9 });
      this._spawnBurst(tx, ty, "#facc15", 22);
      this._spawnBurst(tx, ty, "#22d3ee", 14);
      if (sound) sound.playWin();
      return;
    }

    if (tile.type === TILE_TYPES.BLUE) {
      this._triggerBlueAttract(tx, ty, sound);
    } else if (tile.type === TILE_TYPES.PINK) {
      this._triggerPinkRepel(tx, ty, sound);
    } else if (tile.type === TILE_TYPES.YELLOW) {
      this._triggerYellowRotate(tx, ty, sound);
    } else if (tile.type === TILE_TYPES.PORTAL) {
      this._triggerPortal(tile, sound);
    }
  }

  _collectCoin(tile, sound) {
    tile.coin = false;
    this.coinsCollected++;
    this.effects.push({ kind: "coinPop", x: tile.x, y: tile.y, t: 0, duration: 0.7 });
    this._spawnBurst(tile.x, tile.y, "#facc15", 8);
    if (sound) sound.playCoin();
  }

  _triggerPortal(tile, sound) {
    let dest = null;
    for (let y = 0; y < this.rows && !dest; y++) {
      for (let x = 0; x < this.cols; x++) {
        const t = this.grid[y][x];
        if (t && t !== tile && t.type === TILE_TYPES.PORTAL && t.link === tile.link) { dest = t; break; }
      }
    }
    if (!dest) return;
    this.effects.push({ kind: "portal", x: tile.x, y: tile.y, link: tile.link, t: 0, duration: 0.5 });
    this.effects.push({ kind: "portal", x: dest.x, y: dest.y, link: tile.link, t: 0, duration: 0.5 });
    this._spawnBurst(tile.x, tile.y, "#c4b5fd", 8);
    this._spawnBurst(dest.x, dest.y, "#c4b5fd", 8);
    this.player.fromX = dest.x;
    this.player.fromY = dest.y;
    this.player.x = dest.x;
    this.player.y = dest.y;
    this.player.hopT = 1;
    dest.pulse = 1;
    if (sound) sound.playPortal();
    if (dest.coin) this._collectCoin(dest, sound);
  }

  _triggerBlueAttract(tx, ty, sound) {
    this._resetTileFromPositions();
    const candidates = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (x === tx && y === ty) continue;
        const t = this.grid[y][x];
        if (t && t.type === TILE_TYPES.BLUE) {
          const cheb = Math.max(Math.abs(x - tx), Math.abs(y - ty));
          if (cheb <= 2) {
            candidates.push({ tile: t, dist: Math.abs(x - tx) + Math.abs(y - ty) });
          }
        }
      }
    }

    // Closest first
    candidates.sort((a, b) => a.dist - b.dist || a.tile.y - b.tile.y || a.tile.x - b.tile.x);

    let movedAny = false;
    for (const item of candidates) {
      const t = item.tile;
      const dx = tx - t.x;
      const dy = ty - t.y;
      const steps = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx !== 0) steps.push([Math.sign(dx), 0]);
        if (dy !== 0) steps.push([0, Math.sign(dy)]);
      } else {
        if (dy !== 0) steps.push([0, Math.sign(dy)]);
        if (dx !== 0) steps.push([Math.sign(dx), 0]);
      }

      for (const [sx, sy] of steps) {
        const nx = t.x + sx;
        const ny = t.y + sy;
        if (this.inBounds(nx, ny) && this.grid[ny][nx] === null) {
          this.grid[t.y][t.x] = null;
          t.fromX = t.x;
          t.fromY = t.y;
          t.x = nx;
          t.y = ny;
          t.pulse = 1;
          this.grid[ny][nx] = t;
          movedAny = true;
          this.effects.push({
            kind: "forceLine",
            fromX: t.fromX,
            fromY: t.fromY,
            toX: nx,
            toY: ny,
            color: "#22d3ee",
            t: 0,
            duration: 0.35
          });
          break;
        }
      }
    }

    this.effects.push({ kind: "ring", x: tx, y: ty, color: "#22d3ee", radius: 2.3, inward: true, t: 0, duration: 0.42 });
    this._spawnBurst(tx, ty, "#22d3ee", 10);
    if (movedAny) this.tileAnimT = 0;
    if (sound) sound.playBlueAttract();
  }

  _triggerPinkRepel(tx, ty, sound) {
    this._resetTileFromPositions();
    const candidates = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (x === tx && y === ty) continue;
        const t = this.grid[y][x];
        if (t && t.type === TILE_TYPES.PINK) {
          const cheb = Math.max(Math.abs(x - tx), Math.abs(y - ty));
          if (cheb <= 2) {
            candidates.push({ tile: t, dist: Math.abs(x - tx) + Math.abs(y - ty) });
          }
        }
      }
    }

    // Furthest first so outer tiles clear room for inner tiles
    candidates.sort((a, b) => b.dist - a.dist || a.tile.y - b.tile.y || a.tile.x - b.tile.x);

    let movedAny = false;
    for (const item of candidates) {
      const t = item.tile;
      const dx = t.x - tx;
      const dy = t.y - ty;
      const steps = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx !== 0) steps.push([Math.sign(dx), 0]);
        if (dy !== 0) steps.push([0, Math.sign(dy)]);
      } else {
        if (dy !== 0) steps.push([0, Math.sign(dy)]);
        if (dx !== 0) steps.push([Math.sign(dx), 0]);
      }

      for (const [sx, sy] of steps) {
        const nx = t.x + sx;
        const ny = t.y + sy;
        if (this.inBounds(nx, ny) && this.grid[ny][nx] === null) {
          this.grid[t.y][t.x] = null;
          t.fromX = t.x;
          t.fromY = t.y;
          t.x = nx;
          t.y = ny;
          t.pulse = 1;
          this.grid[ny][nx] = t;
          movedAny = true;
          this.effects.push({
            kind: "forceLine",
            fromX: t.fromX,
            fromY: t.fromY,
            toX: nx,
            toY: ny,
            color: "#f472b6",
            t: 0,
            duration: 0.35
          });
          break;
        }
      }
    }

    this.effects.push({ kind: "ring", x: tx, y: ty, color: "#f472b6", radius: 2.3, inward: false, t: 0, duration: 0.42 });
    this._spawnBurst(tx, ty, "#f472b6", 10);
    if (movedAny) this.tileAnimT = 0;
    if (sound) sound.playPinkRepel();
  }

  _triggerYellowRotate(tx, ty, sound) {
    this._resetTileFromPositions();
    // Ensure 3x3 is in bounds
    if (tx - 1 < 0 || tx + 1 >= this.cols || ty - 1 < 0 || ty + 1 >= this.rows) {
      this.effects.push({ kind: "rotateArc", x: tx, y: ty, t: 0, duration: 0.45 });
      if (sound) sound.playYellowRotate();
      return;
    }

    const snapshot = [];
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        snapshot.push({ ox, oy, tile: this.grid[ty + oy][tx + ox] });
      }
    }

    let movedAny = false;
    for (const item of snapshot) {
      // 90 degrees clockwise: (ox, oy) -> (-oy, ox)
      const nox = -item.oy;
      const noy = item.ox;
      const nx = tx + nox;
      const ny = ty + noy;
      this.grid[ny][nx] = item.tile;
      if (item.tile) {
        item.tile.fromX = tx + item.ox;
        item.tile.fromY = ty + item.oy;
        item.tile.x = nx;
        item.tile.y = ny;
        item.tile.pulse = 0.85;
        movedAny = true;
      }
    }

    this.effects.push({ kind: "rotateArc", x: tx, y: ty, t: 0, duration: 0.48 });
    this._spawnBurst(tx, ty, "#facc15", 12);
    if (movedAny) this.tileAnimT = 0;
    if (sound) sound.playYellowRotate();
  }

  _spawnBurst(gx, gy, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 2) * 0.2;
      const spd = 1.6 + (i % 3) * 0.9;
      this.particles.push({
        x: gx,
        y: gy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        gravity: 0,
        color,
        size: 5 + (i % 3) * 2,
        life: 0,
        maxLife: 0.45 + (i % 2) * 0.15
      });
    }
  }
}

window.TILE_TYPES = TILE_TYPES;
window.PuzzleWorld = PuzzleWorld;
