// Handcrafted Play Mode Levels + 45-Second Recording Mode Choreography

const PLAY_LEVELS = [
  {
    name: "Blue Gravity",
    hint: "Step on BLUE to pull other BLUE tiles toward you.",
    grid: [
      ".......",
      ".S#B.E.",
      "...WB..",
      "......."
    ]
  },
  {
    name: "Pink Repel",
    hint: "Step on PINK to push other PINK tiles away.",
    grid: [
      ".......",
      ".S##.E.",
      "...#P..",
      "...#P..",
      "......."
    ]
  },
  {
    name: "Yellow Spin",
    hint: "Step on YELLOW to rotate the 8 surrounding tiles 90° clockwise.",
    grid: [
      "...#...",
      ".S#Y.E.",
      ".......",
      "......."
    ]
  },
  {
    name: "Color Combo",
    hint: "Rotate a BLUE tile into place, then pull the bridge!",
    grid: [
      "........",
      "...BW...",
      ".S#Y..E.",
      ".....B..",
      "........"
    ]
  },
  {
    name: "Gravity Master",
    hint: "Use Pink, Yellow, and Blue in harmony.",
    grid: [
      "........",
      ".S#P....",
      "..#PBW..",
      "..#.Y..E",
      "......B.",
      "........"
    ]
  }
];

// 7x11 vertical board for 1080x1920 Recording Mode (45.0s seamless loop)
const RECORDING_BOARD = [
  ".E.....",
  "B.B#W.B",
  "..#Y#P.",
  "...#BP.",
  "...#...",
  "...#PP.",
  "...BB..",
  "....P..",
  "...B...",
  "...#...",
  "...S..."
];

// Deterministic timeline of moves (dx, dy) at exact timestamps (seconds)
// Total duration = 45.0s; from 41.5s to 45.0s a seamless anime iris-reset restores t=0.
const RECORDING_TIMELINE = [
  // Phase 1 (0s - 6.5s): Wake up & Blue Attract double bridge
  { t: 1.2, dx: 0, dy: -1 },  // (3,9) #
  { t: 2.1, dx: 0, dy: -1 },  // (3,8) B -> pulls B(3,6) to (3,7)
  { t: 3.6, dx: 0, dy: -1 },  // (3,7) B -> pulls B(4,6) to (3,6)
  { t: 5.0, dx: 0, dy: -1 },  // (3,6) B
  { t: 5.9, dx: 0, dy: -1 },  // (3,5) #

  // Phase 2 (6.5s - 13.5s): Pink Repel & Near Miss
  { t: 7.0, dx: 1, dy: 0 },   // (4,5) P -> blasts P(5,5)->(6,5) & P(4,7)->(4,8)
  { t: 8.6, dx: -1, dy: 0 },  // (3,5) #
  { t: 9.6, dx: 0, dy: -1 },  // (3,4) #
  { t: 10.6, dx: 0, dy: -1 }, // (3,3) #

  // Phase 3 (13.5s - 20.5s): Yellow 90° Spin #1
  { t: 12.2, dx: 0, dy: -1 }, // (3,2) Y -> spins 3x3 CW!
  { t: 14.5, dx: 0, dy: -1 }, // (3,1) #

  // Phase 4 (20.5s - 27.5s): Blue Long-Range Pull
  { t: 16.0, dx: 1, dy: 0 },  // (4,1) B -> pulls B(6,1) across gap to (5,1)!
  { t: 18.2, dx: 1, dy: 0 },  // (5,1) B

  // Phase 5 (27.5s - 34.5s): Pink Repel #2 + Yellow Spin #2 (Surprise Twist!)
  { t: 20.5, dx: 0, dy: 1 },  // (5,2) P -> repels P(5,3) to (5,4)
  { t: 23.0, dx: -1, dy: 0 }, // (4,2) #
  { t: 25.0, dx: -1, dy: 0 }, // (3,2) Y -> Spin #2 brings B into (2,1)!

  // Phase 6 (34.5s - 41.0s): Clever Finale!
  { t: 28.0, dx: 0, dy: -1 }, // (3,1) #
  { t: 30.5, dx: -1, dy: 0 }, // (2,1) B -> pulls B(0,1) into (1,1)!
  { t: 34.0, dx: -1, dy: 0 }, // (1,1) B
  { t: 37.0, dx: 0, dy: -1 }  // (1,0) E -> WIN!
];

window.PLAY_LEVELS = PLAY_LEVELS;
window.RECORDING_BOARD = RECORDING_BOARD;
window.RECORDING_TIMELINE = RECORDING_TIMELINE;
