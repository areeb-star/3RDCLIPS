// Play Mode levels (1-5 handcrafted, 6-20 found with the solver) + 45-Second Recording Mode choreography
// Legend: S start | E exit | # floor | B blue | P pink | Y yellow | W wall | . gap
//         X cracked floor (vanishes after you leave) | T,U portal pairs
//         lowercase c b p y x t u = same tile carrying a gold coin
// par = best possible number of hops (computed by tools/build-levels.js), limit = par + slack

const PLAY_LEVELS = [
  {
    name: "Blue Gravity",
    hint: "Step on BLUE to pull other BLUE tiles toward you.",
    par: 4,
    slack: 6,
    grid: [
      ".......",
      ".S#b.E.",
      "...WB..",
      "......."
    ]
  },
  {
    name: "Pink Repel",
    hint: "Step on PINK to push other PINK tiles away.",
    par: 10,
    slack: 6,
    grid: [
      ".......",
      ".S##.E.",
      "...#p..",
      "...#P..",
      "......."
    ]
  },
  {
    name: "Yellow Spin",
    hint: "Step on YELLOW to rotate the 8 surrounding tiles 90° clockwise.",
    par: 4,
    slack: 5,
    grid: [
      "...c...",
      ".ScY.E.",
      ".......",
      "......."
    ]
  },
  {
    name: "Color Combo",
    hint: "Rotate a BLUE tile into place, then pull the bridge!",
    par: 5,
    slack: 5,
    grid: [
      "........",
      "...bW...",
      ".S#y..E.",
      ".....B..",
      "........"
    ]
  },
  {
    name: "Gravity Master",
    hint: "Use Pink, Yellow, and Blue in harmony.",
    par: 10,
    slack: 4,
    grid: [
      "........",
      ".S#P....",
      "..cPBW..",
      "..c.Y..E",
      "......B.",
      "........"
    ]
  },
  {
    name: "Crumble Path",
    hint: "Cracked orange tiles vanish the moment you step off them. Gold coins are bonus money!",
    par: 7,
    slack: 5,
    grid: [
      "#BX##BX",
      ".##BXB#",
      "S.#.#X.",
      "#c.XB#B",
      "#XB.bE#"
    ]
  },
  {
    name: "Fragile Bridge",
    hint: "Crumbling floors can't be crossed twice. Pull a BLUE tile in to rebuild a route.",
    par: 10,
    slack: 5,
    grid: [
      "X.PBxEW",
      "S.W#.#X",
      "#XX.B#P",
      "##B.c#P",
      ".#X#WX#"
    ]
  },
  {
    name: "Push and Crack",
    hint: "PINK tiles shove each other away. Plan which tiles you can afford to lose.",
    par: 11,
    slack: 5,
    grid: [
      "W####c.Y",
      "S#W...B.",
      "W#PW#b.Y",
      "##YXW#XE",
      ".#YPPW##"
    ]
  },
  {
    name: "Spin the Ruins",
    hint: "A YELLOW spin can swing a whole bridge into place.",
    par: 12,
    slack: 4,
    grid: [
      "S...##EP",
      "XP#WW.##",
      "#BYBXW#B",
      "bbP###.#",
      "WByYXWBB",
      "P.PP#WW#"
    ]
  },
  {
    name: "Falling Stars",
    hint: "Blue pull + yellow spin + cracked floors. Think two moves ahead.",
    par: 13,
    slack: 4,
    grid: [
      "P.#BcX##",
      "YB.Y.##Y",
      "PWXWP.W#",
      ".#BW.P#X",
      "BSW#B#.c",
      "P.YWbBXE"
    ]
  },
  {
    name: "Warp Gate",
    hint: "Portals come in twins: step on one and you pop out of its partner.",
    par: 9,
    slack: 5,
    grid: [
      "BB#W#T#",
      "TbBW##p",
      "PWB#W.P",
      ".S#WW#E",
      "###WWW#"
    ]
  },
  {
    name: "Twin Pull",
    hint: "Warp across, then pull a BLUE tile to open the way.",
    par: 11,
    slack: 5,
    grid: [
      "S##.bTW#",
      "PP.BP.#W",
      "TBB#W#EW",
      "YbWPWB#W",
      "#..Y.BP."
    ]
  },
  {
    name: "Portal Twirl",
    hint: "Tiles can be spun right onto or off a portal.",
    par: 13,
    slack: 4,
    grid: [
      "#BX..YE#",
      "YSXW#p.Y",
      "cWWTY#BP",
      "#BPW#BPW",
      ".#Y.PWXX",
      "XTc#.WBX"
    ]
  },
  {
    name: "Cracked Warp",
    hint: "A warp tile is just a tile. Don't strand yourself.",
    par: 13,
    slack: 4,
    grid: [
      "#SPP.X#B",
      "BB.#W.YB",
      "#T.PW.BY",
      "yBy.T#..",
      "Y#xW#.E#",
      "X#Y.PBW#"
    ]
  },
  {
    name: "Double Portal",
    hint: "Two portal pairs: Warp A goes to A, warp B goes to B.",
    par: 13,
    slack: 4,
    grid: [
      "##bBW##BX",
      "B.X.T####",
      "PSWY##XEW",
      "#.P.#t##x",
      ".#W##.##W",
      "###W#.YP#"
    ]
  },
  {
    name: "Hall of Mirrors",
    hint: "Everything you know, all at once.",
    par: 16,
    slack: 4,
    grid: [
      "XP##WWP.B",
      "YSX..#Wyu",
      "####WYPB.",
      "###PXUX.#",
      "#PWW.WW#.",
      "#P#P..PcE"
    ]
  },
  {
    name: "Rainbow Rift",
    hint: "Blue, pink and yellow tangled around two warps.",
    par: 16,
    slack: 3,
    grid: [
      "BBYX.cW##",
      "###WbYBW#",
      "..W#X.XE#",
      "P.YW.TX#P",
      "WSpP...##",
      "#X#PWT.#B"
    ]
  },
  {
    name: "Starlight Maze",
    hint: "Long routes need good pulls. Use your powers if you get stuck!",
    par: 17,
    slack: 3,
    grid: [
      "##PTYWBB#",
      "PSWP##.EX",
      "ypPBPWPBU",
      "TWWW#B.WB",
      "#PBB.xW#W",
      "XW.WX.XWU",
      "#WWYYP##X"
    ]
  },
  {
    name: "Chaos Garden",
    hint: "Cracked floors, spins and shoves. Almost there.",
    par: 18,
    slack: 3,
    grid: [
      "WXccYB#PY",
      "YXPP.W#.#",
      "#S.#YPW#.",
      "WWX.XY.WX",
      "#..B.WT#X",
      "XBPPWWPWE",
      "YY#.PYtW#"
    ]
  },
  {
    name: "Final Gravity",
    hint: "The last gravity test. Good luck!",
    par: 20,
    slack: 3,
    grid: [
      "#X#UW.BWW",
      "#TUWXWBY.",
      ".BY.#.PP#",
      "W#P.WWxEW",
      "WY#W#P.WB",
      "P#B.B.pYP",
      "S.tB.c#XW"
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
