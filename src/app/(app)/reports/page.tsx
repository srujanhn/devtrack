import type { Metadata } from "next";
import { Reports } from "./view";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  return <Reports />;
}
