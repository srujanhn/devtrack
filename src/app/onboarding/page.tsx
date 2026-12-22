import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateTeam } from "./create-team";
import { Logo } from "@/components/shell";
import { currentTeams, currentUser } from "@/lib/current";

export const metadata: Metadata = { title: "New team" };

export default async function OnboardingPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { team } = await currentTeams(user.id);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 p-6">
      <Logo />
      <CreateTeam first={team === null} />
    </main>
  );
}
