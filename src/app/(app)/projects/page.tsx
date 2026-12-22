import type { Metadata } from "next";
import { Projects } from "./view";

export const metadata: Metadata = { title: "Projects" };

export default function Page() {
  return <Projects />;
}
