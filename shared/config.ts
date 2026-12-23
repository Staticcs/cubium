// Every price, yield and limit in the game lives here.
export const GAME_NAME = 'Cubium';

// Multiplayer on the live site. false = everyone plays their own world, saved in their browser. The shared world's save file is kept.
export const ONLINE = false;
// The game's token on Solana mainnet. Shown to players only: nothing in the game spends it yet, and land sales stay on devnet until they are reviewed.
export const TOKEN = { symbol: '$CUBS', address: '6ZDaKvguvWEURSi6tE8YfgDjgPv8TcHPd9pPqyT2pump' };
export const CFG = {
  // land
  plotSize: 16, grid: 10, path: 2,
  tiers: {
    dock:  { name: 'Dockside', usd: 40, testGold: 4000, upkeep: 420, publicBeds: 8 },
    inner: { name: 'Inner',    usd: 10, testGold: 1000, upkeep: 210, publicBeds: 6 },
    rim:   { name: 'Rim',      usd: 3,  testGold: 300,  upkeep: 105, publicBeds: 4 },
  },
  privateBeds: 24,
  maxPlots: 4,
  graceDays: 30,
  maxPrepayWeeks: 8,
  openNextAt: 0.8,          // next island opens when this share of open land is claimed AND paid up
  maxFriends: 12,
  // farming
  growMs: 180_000,
  yieldFree: 8,             // free beds
  yieldLand: 10,            // claimed land: 125% of free
  ownerCut: 0.10,           // comes out of the farmer's harvest, never minted
  reserveMs: 600_000,       // a grown crop is held for whoever tended it
  energyPerDay: 60,         // one harvest = 1 energy
  // the daily Gold pot: the ONLY place Gold is created
  potStart: 100_000,        // floor on day 0
  potFloorEnd: 20_000,      // floor after potFadeDays
  potFadeDays: 60,
  potPerPlot: 250,          // paid-up land adds to the floor. Plots cost real tokens, so bots cannot fake this
  potFollow: 0.95,          // share of average daily Gold spent
  potDays: 7,
  roundMs: 600_000,         // town pays for deliveries every round
  // each player's daily deliveries: first 100 points count in full, then less, so grinding bots earn less per hour
  pointSteps: [[100, 1], [300, 0.4], [1e9, 0.1]] as [number, number][],
  maxGoldPerPoint: 1,       // price cap so a quiet server can't drain the pot
  // market
  marketFee: 0.05, stallFee: 0.025, maxListings: 10,
  newAccountTradeMs: 24 * 3600_000,
  tradeLevel: 5,
  goldForTokenEnabled: false, // stays off for about 4 weeks after launch
  // combat
  maxHp: 100, regenPerSec: 1.5, deathLoss: 0.2, mobCap: 40,
  // movement
  walk: 5.6, run: 8.4, jump: 8.2, gravity: 23, reach: 7,
  townForgeFee: 20, maxForgeFee: 100,
  startTestGold: 0,
};
export type Cfg = typeof CFG;

// Faster timers and test Gold, for solo play in the browser.
export const SOLO: Partial<Cfg> = { growMs: 25_000, roundMs: 45_000, newAccountTradeMs: 0, tradeLevel: 1, startTestGold: 600, energyPerDay: 200, pointSteps: [[1e9, 1]] };

export const CROPS: Record<string, { name: string; island: number | null; points: number; seed: number; color: number; color2: number }> = {
  wheat:  { name: 'Sunwheat',   island: null, points: 1, seed: 1, color: 0xf2c14e, color2: 0x7fb069 },
  berry:  { name: 'Frostberry', island: 2, points: 2, seed: 6, color: 0x6fb7ff, color2: 0x3f8f8a },
  melon:  { name: 'Dunemelon',  island: 3, points: 2, seed: 6, color: 0xff8a4c, color2: 0x8aa84f },
  cocoa:  { name: 'Vinebean',   island: 4, points: 2, seed: 6, color: 0x9b5de5, color2: 0x2f9e44 },
  pepper: { name: 'Emberpepper',island: 5, points: 2, seed: 6, color: 0xff3b30, color2: 0x5c6b3a },
};

export const TOOLS = [
  { name: 'Wooden tools',  speed: 1,   dmg: 12, dur: 250,  repair: 5 },
  { name: 'Stone tools',   speed: 1.6, dmg: 18, dur: 500,  repair: 15 },
  { name: 'Iron tools',    speed: 2.4, dmg: 26, dur: 1000, repair: 40 },
  { name: 'Crystal tools', speed: 3.4, dmg: 38, dur: 2000, repair: 100 },
];

export type Recipe = { id: string; out: string; n: number; in: Record<string, number>; gold: number; forge?: boolean; tool?: number };
export const RECIPES: Recipe[] = [
  { id: 'planks', out: 'planks', n: 4, in: { log: 1 }, gold: 0 },
  { id: 'bed', out: 'bed', n: 1, in: { planks: 4 }, gold: 0 },
  { id: 'pbed', out: 'pbed', n: 1, in: { planks: 4, cobble: 2 }, gold: 0 },
  { id: 'fence', out: 'fence', n: 4, in: { planks: 2 }, gold: 0 },
  { id: 'bread', out: 'bread', n: 1, in: { wheat: 4 }, gold: 0 },
  { id: 'fert', out: 'fert', n: 2, in: { bone: 1 }, gold: 0 },
  { id: 'bricks', out: 'bricks', n: 4, in: { cobble: 4 }, gold: 2 },
  { id: 'wall', out: 'wall', n: 8, in: { cobble: 4 }, gold: 6 },
  { id: 'marble', out: 'marble', n: 8, in: { cobble: 8 }, gold: 10 },
  { id: 'roof', out: 'roof', n: 8, in: { planks: 4 }, gold: 6 },
  { id: 'blue', out: 'blue', n: 8, in: { planks: 4 }, gold: 6 },
  { id: 'glass', out: 'glass', n: 8, in: { crystal: 1 }, gold: 4 },
  { id: 'lantern', out: 'lantern', n: 2, in: { crystal: 1, planks: 1 }, gold: 4 },
  { id: 'stall', out: 'stall', n: 1, in: { planks: 24 }, gold: 100 },
  { id: 'forge', out: 'forge', n: 1, in: { cobble: 32, iron: 6 }, gold: 200 },
  { id: 'tool1', out: 'Stone tools', n: 1, in: { planks: 6, cobble: 16 }, gold: 0, tool: 1 },
  { id: 'tool2', out: 'Iron tools', n: 1, in: { planks: 8, iron: 14 }, gold: 60, forge: true, tool: 2 },
  { id: 'tool3', out: 'Crystal tools', n: 1, in: { iron: 10, crystal: 20 }, gold: 250, forge: true, tool: 3 },
];
