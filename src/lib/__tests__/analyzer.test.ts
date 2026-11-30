import { describe, expect, it } from "vitest";
import {
  analyzeHookContent,
  classifyHookHeuristic,
  detectLanguageAndScript,
} from "@/lib/ai-analyzer";

describe("Hinglish, Hindi & English hook analysis", () => {
  it("detects Devanagari Hindi, Hinglish Latin, and English scripts", () => {
    expect(
      detectLanguageAndScript("पेट की सूजन 7 दिन में कम करने का आसान तरीका")
    ).toEqual({ language: "hi", script: "devanagari" });

    expect(
      detectLanguageAndScript(
        "Subah khali pet black coffee peene ki galti aapke stomach ko damage karti hai"
      )
    ).toEqual({ language: "hinglish", script: "latin" });

    expect(
      detectLanguageAndScript("We audited 140 SaaS pricing pages in Q3")
    ).toEqual({ language: "en", script: "latin" });
  });

  it("classifies proof-first and warning hooks accurately", () => {
    expect(
      classifyHookHeuristic("7 din jeera water test — bloating score 8/10 se 2/10")
        .hookType
    ).toBe("Result / Proof First");

    expect(
      classifyHookHeuristic("Stop making this 0.5x ultra-wide camera mistake")
        .hookType
    ).toBe("Mistake / Warning");
  });

  it("produces structured JSON with adaptation templates and < $0.01 cost", async () => {
    const result = await analyzeHookContent({
      transcript: "7 din jeera water try kiya aur bloating 8/10 se 2/10 pe aaya",
      ocrText: "7-DAY TEST",
      workspaceNiche: "Gut Health",
    });

    expect(result.hookType).toBe("Result / Proof First");
    expect(result.language).toBe("hinglish");
    expect(result.estimatedCostUsd).toBeLessThan(0.01);
    expect(result.analysisJson.adaptationTemplates.length).toBeGreaterThanOrEqual(2);
  });
});
