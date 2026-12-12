import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AccountDataPanel } from "@/components/routinelle/account/account-data-panel";
import { PrivacyConsentPanel } from "@/components/routinelle/account/privacy-consent-panel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LogoutButton } from "@/components/logout-button";
import {
  listSavedRoutines,
  type SavedRoutineSummary,
} from "@/lib/supabase/generated-routines";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AccountContent />
    </Suspense>
  );
}

function AccountLoading() {
  return (
    <main
      id="main-content"
      className="min-h-screen bg-[#f7f4ef] px-4 py-8 text-[#1f2a24] sm:px-6"
    >
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-xl items-center">
        <Card className="w-full rounded-lg border-[#d8d0c3] bg-white/85 shadow-none">
          <CardHeader>
            <CardTitle className="text-2xl">Loading account</CardTitle>
            <CardDescription>
              Checking whether this account area is ready.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </main>
  );
}

async function AccountContent() {
  await connection();

  if (!hasEnvVars) {
    return (
      <main
        id="main-content"
        className="min-h-screen bg-[#f7f4ef] px-4 py-8 text-[#1f2a24] sm:px-6"
      >
        <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-xl items-center">
          <Card className="w-full rounded-lg border-[#d8d0c3] bg-white/85 shadow-none">
            <CardHeader>
              <CardTitle className="text-2xl">Account setup needed</CardTitle>
              <CardDescription className="leading-6">
                Routinelle can show the public preview without Supabase, but
                account saving and tracking need Supabase environment variables.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm leading-6 text-[#53685d]">
                Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to{" "}
                <code>.env.local</code> before testing login, signup, and saved
                routines.
              </p>
              <Button
                asChild
                className="rounded-lg bg-[#31463a] text-white hover:bg-[#26372e]"
              >
                <Link href="/">Back to public preview</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (error || !user) {
    redirect("/auth/login?next=/account");
  }

  let savedRoutines: SavedRoutineSummary[] = [];
  let savedRoutinesError = false;
  try {
    savedRoutines = await listSavedRoutines(supabase, String(user.sub));
  } catch {
    savedRoutinesError = true;
  }

  return (
    <main
      id="main-content"
      className="min-h-screen bg-[#f7f4ef] px-4 py-6 text-[#1f2a24] sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <nav
          aria-label="Account navigation"
          className="flex items-center justify-between gap-4 text-sm"
        >
          <Link href="/" className="font-semibold">
            Routinelle
          </Link>
          <LogoutButton />
        </nav>

        <Card className="rounded-lg border-[#d8d0c3] bg-white/85 shadow-none">
          <CardHeader>
            <CardTitle className="text-2xl">Your saved routines</CardTitle>
            <CardDescription className="leading-6">
              Signed in as {user.email}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {savedRoutinesError ? (
              <p className="text-sm leading-6 text-[#8a3b2f]" role="alert">
                Saved routines could not be loaded right now. Please try again
                shortly.
              </p>
            ) : savedRoutines.length === 0 ? (
              <p className="text-sm leading-6 text-[#53685d]">
                You haven&apos;t saved a routine yet. Answer a few questions
                and tap &ldquo;Save this routine&rdquo; to keep it here.
              </p>
            ) : (
              <ul className="grid gap-3">
                {savedRoutines.map((routine) => (
                  <li key={routine.id}>
                    <Link
                      href={`/routines/${routine.id}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-[#d8d0c3] bg-[#fbfaf7] p-4 text-sm hover:bg-white"
                    >
                      <span>
                        <span className="block font-semibold text-[#1f2a24]">
                          Routine saved{" "}
                          {new Date(routine.createdAt).toLocaleDateString(
                            "en-GB",
                            { day: "numeric", month: "long", year: "numeric" },
                          )}
                        </span>
                        <span className="block text-[#53685d]">
                          {routine.variant === "gentle-start"
                            ? "Gentle start · view routine and 7-day check-in"
                            : "View routine and 7-day check-in"}
                        </span>
                      </span>
                      <span aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Button
              asChild
              className="rounded-lg bg-[#31463a] text-white hover:bg-[#26372e]"
            >
              <Link href="/onboarding">Start a new routine</Link>
            </Button>
          </CardContent>
        </Card>

        <PrivacyConsentPanel />

        <AccountDataPanel />
      </div>
    </main>
  );
}
