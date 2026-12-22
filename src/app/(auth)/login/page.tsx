import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { demoEnabled } from "@/services/demo";
import { enabledProviders } from "@/services/oauth";

export const metadata: Metadata = { title: "Sign in" };

const PROBLEMS: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  expired: "That sign-in took too long. Please try again.",
  failed: "That didn't work. Check that your email is verified there, then try again.",
  not_configured: "That sign-in method isn't set up on this server yet.",
};

type Props = { searchParams: Promise<{ next?: string | string[]; error?: string | string[] }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next, error } = await searchParams;
  return (
    <AuthForm
      mode="login"
      next={safeNext(String(next ?? ""))}
      problem={PROBLEMS[String(error ?? "")]}
      enabled={enabledProviders()}
      demo={demoEnabled()}
    />
  );
}
