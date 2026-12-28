import { describe, expect, it } from "vitest";
import { defeatedVictoryEmojis } from "../../src/lib/victory-defeated.js";

const order = [
  { id: "cat", emoji: "🐱" },
  { id: "rabbit", emoji: "🐰" },
  { id: "owl", emoji: "🦉" },
  { id: "fox", emoji: "🦊" },
  { id: "unplayed", emoji: "🐝" },
];

describe("victory celebration defeated foes", () => {
  it("includes earlier defeats and the dead final foe, never fled or unused foes", () => {
    expect(defeatedVictoryEmojis(order, ["fox", "unplayed"], ["rabbit"], { id: "fox", hp: 0 }))
      .toEqual(["🐱", "🦉", "🦊"]);
  });

  it("deduplicates sprites and does not infer wins from a shortened queue", () => {
    const duplicate = [...order.slice(0, 3), { id: "owl-2", emoji: "🦉" }, ...order.slice(3)];
    expect(defeatedVictoryEmojis(duplicate, ["fox"], ["rabbit"], { id: "fox", hp: 0 }))
      .toEqual(["🐱", "🦉", "🦊"]);
  });

  it("does not celebrate a synthetic win, living foe, or unknown foe", () => {
    expect(defeatedVictoryEmojis(order, [], [], null)).toEqual([]);
    expect(defeatedVictoryEmojis(order, [], [], { id: "fox", hp: 1 })).toEqual([]);
    expect(defeatedVictoryEmojis(order, [], [], { id: "unknown", hp: 0 })).toEqual([]);
  });
});
