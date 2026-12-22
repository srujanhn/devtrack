import type { Metadata } from "next";
import { Timesheets } from "./view";

export const metadata: Metadata = { title: "Timesheets" };

export default function Page() {
  return <Timesheets />;
}
