import { describe, it, expect } from "vitest";
import { canStartFeatureGuide, onboardingFeatures } from "../data/onboardingFeatures";

describe("first-access feature introduction", () => {
  it("presents the eight requested feature areas in order", () => {
    expect(onboardingFeatures.map(feature => feature.id)).toEqual(["capture", "identify", "rarity", "pricing", "music", "garage", "social", "market"]);
  });
  it("starts only from home after onboarding is ready", () => {
    expect(canStartFeatureGuide("feed", true, false)).toBe(true);
    expect(canStartFeatureGuide("feed", false, false)).toBe(false);
  });
  it("does not reopen after dismissal or completion", () => {
    expect(canStartFeatureGuide("feed", true, true)).toBe(false);
  });
  it("never automatically blocks camera or other screens", () => {
    for (const screen of ["scanner", "mercado", "profile", "notifications", "item-detail"]) {
      expect(canStartFeatureGuide(screen, true, false)).toBe(false);
    }
  });
});