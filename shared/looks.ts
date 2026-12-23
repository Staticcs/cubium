// Player looks. One number holds both choices: character + 100 x colour. Never reorder these lists; saves store the numbers.
export type Look = { name: string; body: number; head?: string; fur?: number };
export const LOOKS: Look[] = [ // body: 0 knight, 1 barbarian, 2 mage, 3 hooded rogue, 4 scout
  { name: 'Knight', body: 0 }, { name: 'Barbarian', body: 1 }, { name: 'Mage', body: 2 }, { name: 'Rogue', body: 3 }, { name: 'Scout', body: 4 },
  { name: 'Fox', body: 4, head: 'fox', fur: 0xe9803c }, { name: 'Panda', body: 1, head: 'panda', fur: 0x3a3d4d }, { name: 'Frog', body: 2, head: 'frog', fur: 0x7cc65a }, { name: 'Cat', body: 4, head: 'cat', fur: 0x6b6f8c },
  { name: 'Bunny', body: 2, head: 'bunny', fur: 0xf6ece6 }, { name: 'Duck', body: 1, head: 'duck', fur: 0xffd552 }, { name: 'Robot', body: 0, head: 'robot', fur: 0xaebfd0 }, { name: 'Astronaut', body: 0, head: 'astro', fur: 0xf2f5fa },
  { name: 'Pumpkin', body: 2, head: 'pumpkin', fur: 0xf08a2c }, { name: 'Mushroom', body: 4, head: 'mushroom', fur: 0xf6e6cf }, { name: 'Crystal', body: 0, head: 'crystal', fur: 0xb7a2ff }];
export const COLORS: { name: string; hex: number }[] = [{ name: 'Original', hex: 0 }, { name: 'Red', hex: 0xe5484d }, { name: 'Orange', hex: 0xf2872e }, { name: 'Gold', hex: 0xf0c02f }, { name: 'Green', hex: 0x3fae5a }, { name: 'Sky', hex: 0x35a7dd }, { name: 'Violet', hex: 0x8659e0 }, { name: 'Pink', hex: 0xf070ae }, { name: 'Midnight', hex: 0x3b4270 }];
export const validSkin = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) % 100 < LOOKS.length && Math.floor((n as number) / 100) < COLORS.length;
export const splitSkin = (n: number) => validSkin(n) ? { char: n % 100, color: Math.floor(n / 100) } : { char: 0, color: 0 };
