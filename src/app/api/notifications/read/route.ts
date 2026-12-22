import { body, userRoute } from "@/lib/api";
import { markReadInput } from "@/lib/validation";
import { markRead } from "@/services/events";

export const POST = userRoute(async ({ req, user }) => {
  await markRead(user.id, (await body(req, markReadInput)).ids);
  return { ok: true };
});
