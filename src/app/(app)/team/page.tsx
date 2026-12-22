import type { Metadata } from "next";
import { TeamPage } from "./view";

export const metadata: Metadata = { title: "Team" };

export default function Page() {
  return <TeamPage />;
}
