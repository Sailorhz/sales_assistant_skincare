import { describe, expect, it } from "vitest";

import { emptyOnboardingAnswers } from "@/lib/domain/skin-profile";
import {
  clearOnboardingDraft,
  loadOnboardingDraft,
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_DRAFT_MAX_AGE_MS,
  saveOnboardingDraft,
} from "@/lib/onboarding/draft-storage";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    map,
  };
}

const draft = {
  answers: { ...emptyOnboardingAnswers, skinType: "oily" as const },
  currentIndex: 8,
  isComplete: true,
  completedAnswersKey: "key",
  routine: null,
  pendingSave: true,
};

describe("onboarding draft storage", () => {
  it("round-trips a draft so answers survive sign-in", () => {
    const storage = memoryStorage();
    saveOnboardingDraft(draft, storage, 1_000);

    expect(loadOnboardingDraft(storage, 2_000)).toEqual({
      ...draft,
      updatedAt: 1_000,
    });
  });

  it("drops drafts older than the max age", () => {
    const storage = memoryStorage();
    saveOnboardingDraft(draft, storage, 0);

    expect(
      loadOnboardingDraft(storage, ONBOARDING_DRAFT_MAX_AGE_MS + 1),
    ).toBeNull();
    expect(storage.map.has(ONBOARDING_DRAFT_KEY)).toBe(false);
  });

  it("drops unreadable drafts", () => {
    const storage = memoryStorage();
    storage.setItem(ONBOARDING_DRAFT_KEY, "{not json");

    expect(loadOnboardingDraft(storage, 0)).toBeNull();
    expect(storage.map.has(ONBOARDING_DRAFT_KEY)).toBe(false);
  });

  it("clears the draft", () => {
    const storage = memoryStorage();
    saveOnboardingDraft(draft, storage, 0);
    clearOnboardingDraft(storage);

    expect(loadOnboardingDraft(storage, 0)).toBeNull();
  });

  it("works without storage (Safari private mode)", () => {
    expect(loadOnboardingDraft(null)).toBeNull();
    expect(() => saveOnboardingDraft(draft, null)).not.toThrow();
  });
});
