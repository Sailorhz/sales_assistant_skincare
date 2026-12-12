import type { GeneratedRoutine } from "@/lib/domain/routine";
import type { OnboardingAnswers } from "@/lib/domain/skin-profile";

// Keeps the questionnaire (and a generated routine) on this device while the
// user signs in or confirms their email. localStorage, not sessionStorage:
// on iOS the confirmation link opens a new Safari tab, which would not see
// sessionStorage from the original tab.
export const ONBOARDING_DRAFT_KEY = "routinelle:onboarding-draft:v1";
export const ONBOARDING_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type OnboardingDraft = {
  answers: OnboardingAnswers;
  currentIndex: number;
  isComplete: boolean;
  completedAnswersKey: string | null;
  routine: GeneratedRoutine | null;
  pendingSave: boolean;
  updatedAt: number;
};

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function getStorage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Safari private mode or blocked storage.
    return null;
  }
}

export function loadOnboardingDraft(
  storage: DraftStorage | null = getStorage(),
  now = Date.now(),
): OnboardingDraft | null {
  if (!storage) return null;

  try {
    const raw = storage.getItem(ONBOARDING_DRAFT_KEY);
    if (!raw) return null;

    const draft = JSON.parse(raw) as Partial<OnboardingDraft>;
    if (
      !draft ||
      typeof draft !== "object" ||
      !draft.answers ||
      typeof draft.updatedAt !== "number" ||
      now - draft.updatedAt > ONBOARDING_DRAFT_MAX_AGE_MS
    ) {
      storage.removeItem(ONBOARDING_DRAFT_KEY);
      return null;
    }

    return {
      answers: draft.answers,
      currentIndex:
        typeof draft.currentIndex === "number" ? draft.currentIndex : 0,
      isComplete: draft.isComplete === true,
      completedAnswersKey: draft.completedAnswersKey ?? null,
      routine: draft.routine ?? null,
      pendingSave: draft.pendingSave === true,
      updatedAt: draft.updatedAt,
    };
  } catch {
    storage.removeItem(ONBOARDING_DRAFT_KEY);
    return null;
  }
}

export function saveOnboardingDraft(
  draft: Omit<OnboardingDraft, "updatedAt">,
  storage: DraftStorage | null = getStorage(),
  now = Date.now(),
) {
  if (!storage) return;

  try {
    storage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ ...draft, updatedAt: now }),
    );
  } catch {
    // Quota or blocked storage: the flow still works within this page.
  }
}

export function clearOnboardingDraft(
  storage: DraftStorage | null = getStorage(),
) {
  try {
    storage?.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    // ignore
  }
}
