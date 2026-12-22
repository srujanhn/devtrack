import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { demoEnabled } from "@/services/demo";
import { enabledProviders } from "@/services/oauth";

export const metadata: Metadata = { title: "Create your account" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default async function RegisterPage({ searchParams }: Props) {
  const { next } = await searchParams;
  return <AuthForm mode="register" next={safeNext(String(next ?? ""))} enabled={enabledProviders()} demo={demoEnabled()} />;
}
