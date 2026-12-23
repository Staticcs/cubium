// Keeps slurs and swearing out of public names and chat.
import { RegExpMatcher, TextCensor, englishDataset, englishRecommendedTransformers, asteriskCensorStrategy } from 'obscenity';
const match = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers }), censor = new TextCensor().setStrategy(asteriskCensorStrategy());
export const maskChat = (s: string) => { const m = match.getAllMatches(s); return m.length ? censor.applyTo(s, m) : s; };
export const okName = (n: string) => match.hasMatch(n) || /^(town|server|admin|moderator|cubium)$/i.test(n) ? 'Player' : n;
