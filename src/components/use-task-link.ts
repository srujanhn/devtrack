"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** The open task lives in the address (?task=…), so it can be linked and shared. */
export function useTaskLink() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const taskId = params.get("task");

  const go = useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(params);
      if (id) next.set("task", id);
      else next.delete("task");
      const search = next.toString();
      router.push(search ? `${pathname}?${search}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  return { taskId, openTask: go as (id: string) => void, closeTask: useCallback(() => go(null), [go]) };
}
