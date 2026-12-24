import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import facts from "../src/facts.json" with { type: "json" };
import { judge, type Kind, type Model, type Recall, review } from "../src/model.ts";
import fixtures from "./fixtures.json" with { type: "json" };

const model = JSON.parse(readFileSync("public/model.json", "utf8")) as Model;
const all = JSON.parse(readFileSync("public/recalls.json", "utf8")) as Recall[];

describe("the browser model", () => {
  it("gives the same answers as the Python model it came from", () => {
    expect(fixtures.length).toBeGreaterThan(10);
    for (const f of fixtures) expect(judge(model, f.kind as Kind, f.why, f.what).chance).toBeCloseTo(f.p, 3);
  });
  it("ranks a deadly food recall above a printing error", () => {
    const listeria = judge(model, 1, "Product may be contaminated with Listeria monocytogenes", "Soft cheese").chance;
    const label = judge(model, 1, "Net weight is printed incorrectly", "Crackers").chance;
    expect(listeria).toBeGreaterThan(0.5);
    expect(label).toBeLessThan(0.15);
  });
  it("copes with empty and strange text", () => {
    for (const s of ["", "123 !!", "é ü", "x".repeat(5000)]) {
      const { chance } = judge(model, 2, s, s);
      expect(chance).toBeGreaterThan(0);
      expect(chance).toBeLessThan(1);
    }
  });
});

describe("the review plan", () => {
  it("catches what the page says at 40%", () => {
    const r = review(all, 0.4);
    expect(r.missed).toBe(107);
    expect(r.caught + r.missed).toBe(facts.danger);
    expect(r.read.length + r.aside.length).toBe(facts.test);
  });
  it("never catches less when a person reads more", () => {
    let last = 0;
    for (let s = 5; s <= 100; s += 5) {
      const { caught } = review(all, s / 100);
      expect(caught).toBeGreaterThanOrEqual(last);
      last = caught;
    }
    expect(last).toBe(facts.danger);
  });
  it("was tested only on recalls later than the ones it learned from", () => {
    expect(all.every((r) => r[1] >= "20250101")).toBe(true);
  });
});

it("reports percentages that match how often the FDA agreed", () => {
  for (const [n, said, was] of facts.bins) {
    expect(n).toBeGreaterThan(100);
    expect(Math.abs(said - was)).toBeLessThan(0.08);
  }
});
