/** Where to go after sign-in. Only paths on this site are allowed. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return "/dashboard";
  try {
    const base = "http://internal.invalid";
    const url = new URL(value, base);
    return url.origin === base ? url.pathname + url.search : "/dashboard";
  } catch {
    return "/dashboard";
  }
}
