import { redirect } from "next/navigation";
import { SWRConfig } from "swr";
import { Shell } from "@/components/shell";
import { WorkspaceProvider } from "@/components/workspace";
import { currentTeams, currentUser } from "@/lib/current";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { team, teams } = await currentTeams(user.id);
  if (!team) redirect("/onboarding");
  return (
    <SWRConfig value={{ dedupingInterval: 500 }}>
      <WorkspaceProvider key={team.id} user={user} team={team} teams={teams}>
        <Shell>{children}</Shell>
      </WorkspaceProvider>
    </SWRConfig>
  );
}
