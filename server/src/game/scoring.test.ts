import { describe, expect, it } from "vitest";
import { calculateScore } from "./scoring";

describe("calculateScore", () => {
  it("awards full base score for an instant correct answer", () => {
    expect(calculateScore({ correct: true, timeSpentMs: 0, timeLimitSeconds: 20 })).toBe(1000);
  });

  it("awards half the base score when correct right at the time limit", () => {
    expect(calculateScore({ correct: true, timeSpentMs: 20_000, timeLimitSeconds: 20 })).toBe(500);
  });

  it("awards zero for a wrong answer regardless of speed", () => {
    expect(calculateScore({ correct: false, timeSpentMs: 0, timeLimitSeconds: 20 })).toBe(0);
  });

  it("awards zero when correct but over the time limit", () => {
    expect(calculateScore({ correct: false, timeSpentMs: 25_000, timeLimitSeconds: 20 })).toBe(0);
  });

  it("clamps ratio so scores never go below the 50% floor even past the limit", () => {
    const score = calculateScore({ correct: true, timeSpentMs: 999_999, timeLimitSeconds: 20 });
    expect(score).toBe(500);
  });

  it("scales linearly between the endpoints", () => {
    const score = calculateScore({ correct: true, timeSpentMs: 10_000, timeLimitSeconds: 20 });
    expect(score).toBe(750);
  });
});
