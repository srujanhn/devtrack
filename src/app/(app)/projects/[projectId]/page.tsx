import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectView } from "./view";
import { currentUser } from "@/lib/current";
import { projectAccess } from "@/services/access";

type Props = { params: Promise<{ projectId: string }> };

async function load({ params }: Props) {
  const user = await currentUser();
  if (!user) return null;
  return projectAccess(user.id, (await params).projectId).catch(() => null);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props))?.project.name ?? "Project" };
}

export default async function Page(props: Props) {
  const found = await load(props);
  if (!found) notFound();
  return <ProjectView projectId={found.project.id} />;
}
