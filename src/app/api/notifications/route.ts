import { userRoute } from "@/lib/api";
import { listNotifications } from "@/services/events";

export const GET = userRoute(async ({ user }) => listNotifications(user.id));
