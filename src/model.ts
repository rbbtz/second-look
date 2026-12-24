/**
 * Runs the recall model in the browser.
 * It is a logistic regression: each word or pair of words adds or takes away a fixed amount, and the sum becomes a percentage.
 * It was trained in Python by tools/train.py. The words are split the same way here as they were there.
 */
export type Model = { bias: number; a: number; b: number; words: Record<string, number> };
export type Kind = 0 | 1 | 2;
export const KINDS = ["Drug", "Food", "Device"] as const;
// Drugs and devices share a letter in the trained file, so they share it here too.
const LETTER = ["d", "f", "d"];
const NAME = ["drug", "food", "device"];

const split = (s: string) => s.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? [];

export function clues(kind: Kind, why: string, what: string) {
  const w = split(why.slice(0, 1500));
  const out = new Set([`k:${NAME[kind]}`]);
  w.forEach((x, i) => {
    out.add(`r:${x}`);
    out.add(`${LETTER[kind]}:${x}`);
    if (i) out.add(`r:${w[i - 1]} ${x}`);
  });
  for (const x of split(what.slice(0, 400))) out.add(`p:${x}`);
  return out;
}
export function judge(m: Model, kind: Kind, why: string, what: string) {
  let sum = m.bias;
  const pull: Record<string, number> = {};
  for (const c of clues(kind, why, what)) {
    const v = m.words[c];
    if (!v) continue;
    sum += v;
    // Credit every word in the clue, so the page can mark it in the text.
    const words = c.slice(2).split(" ");
    if (c[0] !== "k") for (const x of words) pull[x] = (pull[x] ?? 0) + v / words.length;
  }
  return { chance: 1 / (1 + Math.exp(-(m.a * (sum / 1000) + m.b))), pull };
}

/** One recall from 2025 or 2026: kind, start date, firm, product, reason, chance out of 1,000, FDA class, number of products. */
export type Recall = [kind: Kind, start: string, firm: string, what: string, why: string, chance: number, cls: 1 | 2 | 3, products: number];

/** Reads the most worrying share first, and reports what the rest was hiding. */
export function review(all: Recall[], share: number) {
  const sorted = [...all].sort((a, b) => b[5] - a[5]);
  const n = Math.round(sorted.length * share);
  const read = sorted.slice(0, n);
  const aside = sorted.slice(n);
  const danger = (l: Recall[]) => l.filter((r) => r[6] === 1).length;
  return { read, aside, caught: danger(read), missed: danger(aside) };
}
export const day = (s: string) =>
  new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6))).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
