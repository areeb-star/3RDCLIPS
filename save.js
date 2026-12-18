// Save data + shop catalogue for 3RDCLIPS — Color Gravity Puzzle
// Everything lives in localStorage (falls back to memory if the browser blocks it).

const SAVE_KEY = "3rdclips_color_gravity_save_v2";
const COIN_VALUE = 6; // money per gold coin picked up

// Items you can buy with in-game money. "inv" is the key in the save inventory.
const SHOP_ITEMS = [
  { id: "chance", name: "Extra Chance", price: 60, icon: "♥",
    desc: "Fail a level (out of moves or stuck)? Revive on the spot with +5 moves." },
  { id: "hint",   name: "Hint", price: 30, icon: "?",
    desc: "Shows your next best move, worked out by the puzzle solver. Free if no route exists." },
  { id: "rewind", name: "Rewind", price: 20, icon: "↶",
    desc: "Undo your last move. Every level includes one free Rewind." },
  { id: "moves",  name: "+5 Moves", price: 35, icon: "+5",
    desc: "Adds 5 hops to this level's move limit. Use it any time." },
  { id: "leap",   name: "Leap", price: 45, icon: "»",
    desc: "Next hop jumps 2 tiles in a straight line, over gaps, walls and anything else." },
  { id: "bridge", name: "Bridge", price: 40, icon: "▦",
    desc: "Lay a floor tile on an empty gap right next to you." },
  { id: "double", name: "Double Coins", price: 75, icon: "x2",
    desc: "Doubles the money you earn on your next stage clear." }
];

const DEFAULT_SAVE = {
  coins: 60,
  inv: { chance: 1, hint: 1, rewind: 0, moves: 0, leap: 0, bridge: 0, double: 0 },
  levels: {},       // { "0": { stars: 3, best: 4 } }
  doubleActive: false,
  sound: true
};

const SaveStore = (() => {
  let memory = null;
  let data = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function merge(raw) {
    const d = clone(DEFAULT_SAVE);
    if (!raw || typeof raw !== "object") return d;
    if (typeof raw.coins === "number") d.coins = Math.max(0, Math.floor(raw.coins));
    if (raw.inv) for (const k of Object.keys(d.inv)) if (typeof raw.inv[k] === "number") d.inv[k] = Math.max(0, Math.floor(raw.inv[k]));
    if (raw.levels && typeof raw.levels === "object") d.levels = raw.levels;
    d.doubleActive = !!raw.doubleActive;
    if (typeof raw.sound === "boolean") d.sound = raw.sound;
    return d;
  }

  function load() {
    let raw = null;
    try {
      const s = window.localStorage.getItem(SAVE_KEY);
      if (s) raw = JSON.parse(s);
    } catch (e) { raw = memory; }
    data = merge(raw);
    return data;
  }

  function persist() {
    memory = clone(data);
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* keep memory copy */ }
  }

  function get() { if (!data) load(); return data; }

  function reset() { data = clone(DEFAULT_SAVE); persist(); return data; }

  function isUnlocked(idx) { return idx === 0 || !!get().levels[String(idx - 1)]; }
  function stars(idx) { const l = get().levels[String(idx)]; return l ? l.stars : 0; }
  function isCleared(idx) { return !!get().levels[String(idx)]; }
  function totalStars() { return Object.values(get().levels).reduce((a, l) => a + (l.stars || 0), 0); }

  function buy(id) {
    const item = SHOP_ITEMS.find(i => i.id === id);
    const d = get();
    if (!item || d.coins < item.price) return false;
    d.coins -= item.price;
    d.inv[id] += 1;
    persist();
    return true;
  }

  return { load, persist, get, reset, isUnlocked, isCleared, stars, totalStars, buy };
})();

window.SaveStore = SaveStore;
window.SHOP_ITEMS = SHOP_ITEMS;
window.COIN_VALUE = COIN_VALUE;
