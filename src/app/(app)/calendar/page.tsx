import type { Metadata } from "next";
import { Calendar } from "./view";

export const metadata: Metadata = { title: "Calendar" };

export default function Page() {
  return <Calendar />;
}
