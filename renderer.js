// Pure Flat 2D Japanese Anime Arcade Renderer
// Clean outlines, flat cel-shaded colors, indigo/cyan/pink/yellow/lavender palette
// Zero 3D, zero perspective, zero photorealism.

class AnimeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.overlay = null; // { hint:{x,y,dx,dy}, targets:[{x,y}] } set by the game in Play Mode
    this.colors = {
      bgTop: "#1a1747",
      bgBottom: "#2b256b",
      indigoDeep: "#151336",
      indigo: "#1e1b4b",
      indigoMid: "#312e81",
      lavender: "#c4b5fd",
      lavenderSoft: "#ede9fe",
      floorTop: "#e0d7ff",
      floorEdge: "#a78bfa",
      blueTop: "#22d3ee",
      blueLight: "#67e8f9",
      blueEdge: "#0891b2",
      pinkTop: "#f472b6",
      pinkLight: "#f9a8d4",
      pinkEdge: "#db2777",
      yellowTop: "#facc15",
      yellowLight: "#fef08a",
      yellowEdge: "#ca8a04",
      wallTop: "#312e81",
      wallLight: "#4338ca",
      wallEdge: "#151336",
      exitTop: "#fef08a",
      exitGlow: "#22d3ee",
      crumbleTop: "#fdba74",
      crumbleLight: "#fed7aa",
      crumbleEdge: "#c2410c",
      portalATop: "#8b5cf6",
      portalALight: "#c4b5fd",
      portalAEdge: "#5b21b6",
      portalBTop: "#2dd4bf",
      portalBLight: "#99f6e4",
      portalBEdge: "#0f766e",
      coin: "#facc15",
      coinEdge: "#a16207",
      skin: "#ffe4d6",
      skinShadow: "#f8c4b4",
      hair: "#2e1065",
      hairHighlight: "#a855f7",
      outfit: "#22d3ee",
      outfitAccent: "#f472b6"
    };
  }

  easeOutBack(x) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  getBoardLayout(world, safeInsets = null) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const left = safeInsets ? safeInsets.left : W * 0.10;
    const right = safeInsets ? safeInsets.right : W * 0.10;
    const top = safeInsets ? safeInsets.top : H * 0.14;
    const bottom = safeInsets ? safeInsets.bottom : H * 0.14;

    const availW = Math.max(120, W - left - right);
    const availH = Math.max(120, H - top - bottom);
    const colsSpan = safeInsets ? world.cols + 0.42 : world.cols;
    const rowsSpan = safeInsets ? world.rows + 0.42 : world.rows;
    const tileSize = Math.floor(Math.min(availW / colsSpan, availH / rowsSpan));
    const boardW = tileSize * world.cols;
    const boardH = tileSize * world.rows;
    const originX = Math.floor(left + (availW - boardW) / 2);
    const originY = Math.floor(top + (availH - boardH) / 2);
    return { tileSize, boardW, boardH, originX, originY };
  }

  render(world, timeSec, loopDuration = 45.0, irisProgress = 0, safeInsets = null) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Periodic phase for seamless 45s loop
    const phase = (timeSec % loopDuration) / loopDuration;
    const twoPi = Math.PI * 2;

    // 1. Flat 2D Anime Sky Backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, this.colors.bgTop);
    grad.addColorStop(1, this.colors.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    this._drawAnimeBackdrop(ctx, W, H, phase, twoPi);

    // 2. Compute Grid Layout (centered, pure 2D top-down)
    const { tileSize, boardW, boardH, originX, originY } = this.getBoardLayout(world, safeInsets);

    // Subtle board frame
    this._drawBoardFrame(ctx, originX, originY, boardW, boardH, tileSize);

    // 3. Draw Gap Slots (subtle cel-shaded empty grid cells)
    for (let y = 0; y < world.rows; y++) {
      for (let x = 0; x < world.cols; x++) {
        const px = originX + x * tileSize;
        const py = originY + y * tileSize;
        this._drawEmptyCell(ctx, px, py, tileSize);
      }
    }

    // 4. Collect & Draw Tiles (sorted by Y for clean 2D overlap)
    const tiles = [];
    for (let y = 0; y < world.rows; y++) {
      for (let x = 0; x < world.cols; x++) {
        const t = world.grid[y][x];
        if (t) tiles.push(t);
      }
    }

    const animEase = this.easeInOutCubic(world.tileAnimT);
    for (const t of tiles) {
      const gx = t.fromX + (t.x - t.fromX) * animEase;
      const gy = t.fromY + (t.y - t.fromY) * animEase;
      const px = originX + gx * tileSize;
      const py = originY + gy * tileSize;
      this._drawTile(ctx, t, px, py, tileSize, phase, twoPi);
    }

    // 5. Draw Visual Effects (force lines, rings, rotation arcs)
    this._drawEffects(ctx, world, originX, originY, tileSize);

    // 6. Draw Cute Anime Character
    this._drawCharacter(ctx, world, originX, originY, tileSize, phase, twoPi);

    // 6b. Play-mode overlays (hint arrow, power-up targets)
    if (this.overlay) this._drawOverlay(ctx, world, originX, originY, tileSize, phase, twoPi);

    // 7. Draw Cel-Shaded Sparkle Particles
    this._drawParticles(ctx, world, originX, originY, tileSize);

    // 8. Seamless Loop Iris Wipe (used at end/start of 45s loop if irisProgress > 0)
    if (irisProgress > 0) {
      this._drawIrisWipe(ctx, W, H, irisProgress);
    }
  }

  _drawAnimeBackdrop(ctx, W, H, phase, twoPi) {
    // Subtle diagonal anime speed-grid lines (static/periodic)
    ctx.save();
    ctx.strokeStyle = "rgba(196, 181, 253, 0.06)";
    ctx.lineWidth = 2;
    const step = 90;
    const shift = phase * step * 3; // integer multiple -> exact match at phase=0 and phase=1
    for (let x = -H; x < W + H; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + (shift % step), 0);
      ctx.lineTo(x + (shift % step) - H * 0.35, H);
      ctx.stroke();
    }

    // Floating flat 2D anime stars & diamonds (periodic orbits)
    const motifs = [
      { bx: 0.14, by: 0.12, r: 14, color: "#22d3ee", freq: 2 },
      { bx: 0.85, by: 0.15, r: 18, color: "#f472b6", freq: 3 },
      { bx: 0.12, by: 0.45, r: 10, color: "#facc15", freq: 2 },
      { bx: 0.88, by: 0.52, r: 12, color: "#c4b5fd", freq: 4 },
      { bx: 0.16, by: 0.84, r: 16, color: "#f472b6", freq: 3 },
      { bx: 0.84, by: 0.86, r: 14, color: "#22d3ee", freq: 2 },
      { bx: 0.50, by: 0.07, r: 11, color: "#facc15", freq: 3 },
      { bx: 0.50, by: 0.93, r: 12, color: "#c4b5fd", freq: 2 }
    ];

    for (let i = 0; i < motifs.length; i++) {
      const m = motifs[i];
      const cx = m.bx * W + Math.sin(twoPi * m.freq * phase + i) * 14;
      const cy = m.by * H + Math.cos(twoPi * m.freq * phase + i) * 18;
      const scale = 0.85 + 0.2 * Math.sin(twoPi * m.freq * phase + i * 1.5);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.fillStyle = m.color;
      ctx.globalAlpha = 0.35;
      this._drawFourPointStar(ctx, 0, 0, m.r);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawFourPointStar(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.closePath();
  }

  _drawBoardFrame(ctx, ox, oy, bw, bh, ts) {
    const pad = Math.round(ts * 0.18);
    ctx.save();
    ctx.fillStyle = "#151336";
    ctx.strokeStyle = "#4338ca";
    ctx.lineWidth = 4;
    this._roundRect(ctx, ox - pad, oy - pad, bw + pad * 2, bh + pad * 2, 24);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawEmptyCell(ctx, px, py, ts) {
    const m = Math.round(ts * 0.08);
    ctx.save();
    ctx.fillStyle = "rgba(49, 46, 129, 0.28)";
    ctx.strokeStyle = "rgba(196, 181, 253, 0.12)";
    ctx.lineWidth = 2;
    this._roundRect(ctx, px + m, py + m, ts - m * 2, ts - m * 2, Math.round(ts * 0.14));
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawTile(ctx, tile, px, py, ts, phase, twoPi) {
    const m = Math.round(ts * 0.06);
    const w = ts - m * 2;
    const h = ts - m * 2;
    const x = px + m;
    const y = py + m;
    const r = Math.round(ts * 0.16);

    const pulseScale = 1 + tile.pulse * 0.10;
    const cx = x + w / 2;
    const cy = y + h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulseScale, pulseScale);
    ctx.translate(-cx, -cy);

    let topColor = this.colors.floorTop;
    let edgeColor = this.colors.floorEdge;
    let lightColor = "#ffffff";

    if (tile.type === TILE_TYPES.BLUE) {
      topColor = this.colors.blueTop;
      edgeColor = this.colors.blueEdge;
      lightColor = this.colors.blueLight;
    } else if (tile.type === TILE_TYPES.PINK) {
      topColor = this.colors.pinkTop;
      edgeColor = this.colors.pinkEdge;
      lightColor = this.colors.pinkLight;
    } else if (tile.type === TILE_TYPES.YELLOW) {
      topColor = this.colors.yellowTop;
      edgeColor = this.colors.yellowEdge;
      lightColor = this.colors.yellowLight;
    } else if (tile.type === TILE_TYPES.WALL) {
      topColor = this.colors.wallTop;
      edgeColor = this.colors.wallEdge;
      lightColor = this.colors.wallLight;
    } else if (tile.type === TILE_TYPES.EXIT) {
      topColor = this.colors.exitTop;
      edgeColor = "#eab308";
      lightColor = "#ffffff";
    } else if (tile.type === TILE_TYPES.CRUMBLE) {
      topColor = this.colors.crumbleTop;
      edgeColor = this.colors.crumbleEdge;
      lightColor = this.colors.crumbleLight;
    } else if (tile.type === TILE_TYPES.PORTAL) {
      const b = tile.link === "U";
      topColor = b ? this.colors.portalBTop : this.colors.portalATop;
      edgeColor = b ? this.colors.portalBEdge : this.colors.portalAEdge;
      lightColor = b ? this.colors.portalBLight : this.colors.portalALight;
    }

    if (tile.crumbling) {
      ctx.translate(Math.sin(phase * twoPi * 700) * 3, 0);
      ctx.globalAlpha = 0.75;
    }

    const lip = Math.max(5, Math.round(ts * 0.08));

    // Flat 2D cel-shaded bottom lip
    ctx.fillStyle = edgeColor;
    this._roundRect(ctx, x, y + lip * 0.5, w, h, r);
    ctx.fill();

    // Main flat tile face
    ctx.fillStyle = topColor;
    this._roundRect(ctx, x, y - lip * 0.35, w, h - lip * 0.35, r);
    ctx.fill();

    // Crisp cel-shaded highlight band (top-left)
    ctx.fillStyle = lightColor;
    ctx.globalAlpha = 0.45;
    this._roundRect(ctx, x + 6, y - lip * 0.35 + 5, w - 12, Math.max(6, h * 0.18), r * 0.5);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Thick anime dark-indigo outline
    ctx.strokeStyle = this.colors.indigoDeep;
    ctx.lineWidth = Math.max(3, Math.round(ts * 0.045));
    this._roundRect(ctx, x, y - lip * 0.35, w, h - lip * 0.35, r);
    ctx.stroke();

    // Inner flat 2D symbol
    const symY = cy - lip * 0.25;
    this._drawTileSymbol(ctx, tile.type, cx, symY, ts, phase, twoPi, tile);

    // Gold coin riding on the tile
    if (tile.coin) this._drawCoin(ctx, x + w - ts * 0.2, y + ts * 0.18 + Math.sin(phase * twoPi * 90 + tile.id) * 3, ts);

    ctx.restore();
  }

  _drawCoin(ctx, cx, cy, ts) {
    const r = ts * 0.13;
    ctx.save();
    ctx.fillStyle = this.colors.coin;
    ctx.strokeStyle = this.colors.indigoDeep;
    ctx.lineWidth = Math.max(2.5, ts * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = this.colors.coinEdge;
    ctx.lineWidth = Math.max(2, ts * 0.025);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.5);
    ctx.lineTo(cx, cy + r * 0.5);
    ctx.stroke();
    ctx.fillStyle = "#fffbe0";
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.35, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawTileSymbol(ctx, type, cx, cy, ts, phase, twoPi, tile) {
    ctx.save();
    ctx.strokeStyle = this.colors.indigoDeep;
    ctx.fillStyle = this.colors.indigoDeep;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const s = ts * 0.22;
    ctx.lineWidth = Math.max(3, ts * 0.045);

    if (type === TILE_TYPES.BLUE) {
      // Inward attraction arrows + center dot
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.25, 0, twoPi);
      ctx.fill();
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of dirs) {
        const ax = cx + dx * s * 0.95;
        const ay = cy + dy * s * 0.95;
        const tx = cx + dx * s * 0.48;
        const ty = cy + dy * s * 0.48;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    } else if (type === TILE_TYPES.PINK) {
      // Outward repel diamond + 4 outward ticks
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.42);
      ctx.lineTo(cx + s * 0.42, cy);
      ctx.lineTo(cx, cy + s * 0.42);
      ctx.lineTo(cx - s * 0.42, cy);
      ctx.closePath();
      ctx.stroke();
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of dirs) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * s * 0.62, cy + dy * s * 0.62);
        ctx.lineTo(cx + dx * s * 1.0, cy + dy * s * 1.0);
        ctx.stroke();
      }
    } else if (type === TILE_TYPES.YELLOW) {
      // 90-degree clockwise rotation arc
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.68, -Math.PI * 0.75, Math.PI * 0.55);
      ctx.stroke();
      // Arrowhead at end
      const ex = cx + Math.cos(Math.PI * 0.55) * s * 0.68;
      const ey = cy + Math.sin(Math.PI * 0.55) * s * 0.68;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + s * 0.35, ey - s * 0.15);
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + s * 0.12, ey + s * 0.32);
      ctx.stroke();
    } else if (type === TILE_TYPES.EXIT) {
      // Glowing anime star portal (periodic rotation = 3 full turns per 45s)
      const rot = twoPi * 6 * phase;
      const pulse = 1 + 0.1 * Math.sin(twoPi * 12 * phase);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = "#22d3ee";
      ctx.strokeStyle = this.colors.indigoDeep;
      ctx.lineWidth = Math.max(2.5, ts * 0.04);
      this._drawFourPointStar(ctx, 0, 0, s * 1.15);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (type === TILE_TYPES.CRUMBLE) {
      // Zig-zag crack
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.2, cy - s * 1.0);
      ctx.lineTo(cx + s * 0.25, cy - s * 0.35);
      ctx.lineTo(cx - s * 0.2, cy + s * 0.05);
      ctx.lineTo(cx + s * 0.3, cy + s * 0.55);
      ctx.lineTo(cx, cy + s * 1.0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.25, cy - s * 0.35);
      ctx.lineTo(cx + s * 0.8, cy - s * 0.5);
      ctx.stroke();
    } else if (type === TILE_TYPES.PORTAL) {
      // Swirling twin-portal rings (periodic spin)
      const rot = twoPi * 10 * phase;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.95, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.55, Math.PI, Math.PI * 2.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.16, 0, twoPi);
      ctx.fill();
      ctx.restore();
      // letter pip so you can tell the pairs apart
      if (tile) {
        ctx.fillStyle = this.colors.indigoDeep;
        ctx.font = `900 ${Math.round(ts * 0.17)}px "Segoe UI", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(tile.link === "U" ? "B" : "A", cx, cy + s * 1.35);
      }
    } else if (type === TILE_TYPES.WALL) {
      // Crisp X / crystal cross
      ctx.strokeStyle = "#6366f1";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.45, cy - s * 0.45);
      ctx.lineTo(cx + s * 0.45, cy + s * 0.45);
      ctx.moveTo(cx + s * 0.45, cy - s * 0.45);
      ctx.lineTo(cx - s * 0.45, cy + s * 0.45);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawEffects(ctx, world, ox, oy, ts) {
    ctx.save();
    for (const fx of world.effects) {
      const p = Math.min(1, fx.t);
      if (fx.kind === "ring") {
        const cx = ox + (fx.x + 0.5) * ts;
        const cy = oy + (fx.y + 0.5) * ts;
        const r = fx.inward
          ? ts * fx.radius * (1 - p * 0.75)
          : ts * (0.4 + p * fx.radius * 0.9);
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.lineWidth = 6 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === "forceLine") {
        const x1 = ox + (fx.fromX + 0.5) * ts;
        const y1 = oy + (fx.fromY + 0.5) * ts;
        const x2 = ox + (fx.toX + 0.5) * ts;
        const y2 = oy + (fx.toY + 0.5) * ts;
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (fx.kind === "rotateArc") {
        const cx = ox + (fx.x + 0.5) * ts;
        const cy = oy + (fx.y + 0.5) * ts;
        const r = ts * 1.25;
        ctx.strokeStyle = "#facc15";
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(cx, cy, r, p * Math.PI * 0.5, p * Math.PI * 0.5 + Math.PI * 1.3);
        ctx.stroke();
      } else if (fx.kind === "portal") {
        const cx = ox + (fx.x + 0.5) * ts;
        const cy = oy + (fx.y + 0.5) * ts;
        ctx.strokeStyle = fx.link === "U" ? "#2dd4bf" : "#a78bfa";
        ctx.globalAlpha = (1 - p) * 0.95;
        ctx.lineWidth = 7 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.arc(cx, cy, ts * (0.9 - p * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, ts * (0.3 + p * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === "coinPop") {
        const cx = ox + (fx.x + 0.5) * ts;
        const cy = oy + (fx.y + 0.5) * ts - p * ts * 0.9;
        ctx.globalAlpha = 1 - p * p;
        this._drawCoin(ctx, cx, cy - ts * 0.2, ts * 1.3);
      } else if (fx.kind === "win") {
        const cx = ox + (fx.x + 0.5) * ts;
        const cy = oy + (fx.y + 0.5) * ts;
        ctx.strokeStyle = "#fef08a";
        ctx.globalAlpha = (1 - p);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, ts * (0.5 + p * 2.5), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawCharacter(ctx, world, ox, oy, ts, phase, twoPi) {
    const pl = world.player;
    const hopT = pl.hopT;
    const gx = pl.fromX + (pl.x - pl.fromX) * hopT;
    const gy = pl.fromY + (pl.y - pl.fromY) * hopT;

    // Smooth parabolic hop arc + cute idle bob (periodic in phase!)
    const hopArc = Math.sin(hopT * Math.PI) * ts * 0.36;
    const idleBob = hopT >= 1 ? Math.sin(twoPi * 30 * phase) * ts * 0.035 : 0;

    // Squash & stretch
    let sx = 1;
    let sy = 1;
    if (hopT < 1) {
      const s = Math.sin(hopT * Math.PI);
      sx = 1 - s * 0.14;
      sy = 1 + s * 0.18;
    } else {
      sx = 1 + Math.sin(twoPi * 30 * phase) * 0.03;
      sy = 1 - Math.sin(twoPi * 30 * phase) * 0.03;
    }

    const cx = ox + (gx + 0.5) * ts;
    const cy = oy + (gy + 0.45) * ts - hopArc + idleBob;

    // Flat 2D ground shadow ellipse
    ctx.save();
    ctx.fillStyle = "rgba(21, 19, 54, 0.38)";
    const shScale = 1 - (hopArc / (ts * 0.6)) * 0.4;
    ctx.beginPath();
    ctx.ellipse(
      ox + (gx + 0.5) * ts,
      oy + (gy + 0.72) * ts,
      ts * 0.24 * shScale,
      ts * 0.09 * shScale,
      0, 0, twoPi
    );
    ctx.fill();
    ctx.restore();

    // Cute Chibi Anime Character
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);

    const r = ts * 0.28;
    const outline = Math.max(3, ts * 0.04);
    ctx.lineWidth = outline;
    ctx.strokeStyle = this.colors.indigoDeep;
    ctx.lineJoin = "round";

    // Back twin-tail hair puffs
    ctx.fillStyle = this.colors.hair;
    ctx.beginPath();
    ctx.arc(-r * 0.85, -r * 0.15, r * 0.46, 0, twoPi);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.15, r * 0.46, 0, twoPi);
    ctx.fill();
    ctx.stroke();

    // Cute body / tunic
    ctx.fillStyle = this.colors.outfit;
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, r * 0.35);
    ctx.lineTo(r * 0.52, r * 0.35);
    ctx.lineTo(r * 0.65, r * 1.05);
    ctx.quadraticCurveTo(0, r * 1.22, -r * 0.65, r * 1.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pink ribbon collar
    ctx.fillStyle = this.colors.outfitAccent;
    ctx.beginPath();
    ctx.arc(0, r * 0.52, r * 0.18, 0, twoPi);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = this.colors.skin;
    ctx.beginPath();
    ctx.arc(0, -r * 0.12, r * 0.78, 0, twoPi);
    ctx.fill();
    ctx.stroke();

    // Bangs / Hair top
    ctx.fillStyle = this.colors.hair;
    ctx.beginPath();
    ctx.arc(0, -r * 0.22, r * 0.80, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(r * 0.35, -r * 0.25, 0, -r * 0.42);
    ctx.quadraticCurveTo(-r * 0.35, -r * 0.25, -r * 0.78, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hair highlight arc
    ctx.strokeStyle = this.colors.hairHighlight;
    ctx.lineWidth = Math.max(2, ts * 0.025);
    ctx.beginPath();
    ctx.arc(0, -r * 0.35, r * 0.48, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();

    // Cute star hairclip
    ctx.fillStyle = this.colors.yellowTop;
    ctx.strokeStyle = this.colors.indigoDeep;
    ctx.lineWidth = Math.max(2, ts * 0.025);
    this._drawFourPointStar(ctx, r * 0.48, -r * 0.52, r * 0.22);
    ctx.fill();
    ctx.stroke();

    // Expressive Anime Eyes
    const lookX = pl.facing * r * 0.06;
    if (world.won) {
      // Happy ^ ^ eyes
      ctx.strokeStyle = this.colors.indigoDeep;
      ctx.lineWidth = Math.max(2.5, ts * 0.032);
      for (const ex of [-r * 0.28, r * 0.28]) {
        ctx.beginPath();
        ctx.arc(ex + lookX, -r * 0.02, r * 0.14, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
    } else {
      for (const ex of [-r * 0.28, r * 0.28]) {
        ctx.fillStyle = this.colors.indigoDeep;
        ctx.beginPath();
        ctx.ellipse(ex + lookX, -r * 0.04, r * 0.13, r * 0.17, 0, 0, twoPi);
        ctx.fill();

        // Crisp white anime eye catchlight
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex + lookX - r * 0.04, -r * 0.09, r * 0.055, 0, twoPi);
        ctx.fill();
      }
    }

    // Soft pink anime blush
    ctx.fillStyle = "rgba(244, 114, 182, 0.55)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.46, r * 0.12, r * 0.13, r * 0.07, 0, 0, twoPi);
    ctx.ellipse(r * 0.46, r * 0.12, r * 0.13, r * 0.07, 0, 0, twoPi);
    ctx.fill();

    // Cute tiny smile
    ctx.strokeStyle = this.colors.indigoDeep;
    ctx.lineWidth = Math.max(2, ts * 0.025);
    ctx.beginPath();
    ctx.arc(lookX, r * 0.12, r * 0.10, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  _drawOverlay(ctx, world, ox, oy, ts, phase, twoPi) {
    const o = this.overlay;
    const beat = 0.5 + 0.5 * Math.sin(twoPi * 135 * phase);
    ctx.save();
    if (o.targets) {
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.strokeStyle = o.targetColor || "#a7f3d0";
      for (const t of o.targets) {
        ctx.globalAlpha = 0.55 + 0.45 * beat;
        this._roundRect(ctx, ox + t.x * ts + ts * 0.06, oy + t.y * ts + ts * 0.06, ts * 0.88, ts * 0.88, ts * 0.16);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    if (o.hint) {
      const h = o.hint;
      const tx = world.player.x + h.dx, ty = world.player.y + h.dy;
      ctx.globalAlpha = 0.5 + 0.5 * beat;
      ctx.strokeStyle = "#ffffff";
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 6;
      this._roundRect(ctx, ox + tx * ts + ts * 0.04, oy + ty * ts + ts * 0.04, ts * 0.92, ts * 0.92, ts * 0.18);
      ctx.fill();
      ctx.stroke();
      // bouncing chevron on the target tile
      const cx = ox + (tx + 0.5) * ts + h.dx * beat * ts * 0.06;
      const cy = oy + (ty + 0.5) * ts + h.dy * beat * ts * 0.06;
      ctx.globalAlpha = 1;
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(h.dy, h.dx));
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = this.colors.indigoDeep;
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      const a = ts * 0.16;
      ctx.beginPath();
      ctx.moveTo(a, 0);
      ctx.lineTo(-a * 0.8, -a * 1.1);
      ctx.lineTo(-a * 0.8, a * 1.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawParticles(ctx, world, ox, oy, ts) {
    ctx.save();
    for (const p of world.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      const px = ox + (p.x + 0.5) * ts;
      const py = oy + (p.y + 0.5) * ts;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = this.colors.indigoDeep;
      ctx.lineWidth = 2;
      this._drawFourPointStar(ctx, px, py, p.size * (0.6 + 0.4 * alpha));
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawIrisWipe(ctx, W, H, progress) {
    // progress: 0 -> 1 (closed at 0.5)
    // 0..0.5: iris closes from full screen to 0
    // 0.5..1: iris opens from 0 to full screen
    const maxR = Math.hypot(W, H) * 0.65;
    let openR;
    if (progress <= 0.5) {
      const k = 1 - progress * 2;
      openR = maxR * k * k;
    } else {
      const k = (progress - 0.5) * 2;
      openR = maxR * k * k;
    }

    ctx.save();
    ctx.fillStyle = this.colors.indigoDeep;
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(W / 2, H / 2, Math.max(0, openR), 0, Math.PI * 2, true);
    ctx.fill();

    if (openR > 2 && openR < maxR * 0.95) {
      ctx.strokeStyle = this.colors.lavender;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, openR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
}

window.AnimeRenderer = AnimeRenderer;
