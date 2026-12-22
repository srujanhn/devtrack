import { body, userRoute } from "@/lib/api";
import { profileInput } from "@/lib/validation";
import { getProfile, updateProfile } from "@/services/accounts";

export const GET = userRoute(async ({ user }) => getProfile(user.id));

export const PATCH = userRoute(async ({ req, user }) => updateProfile(user.id, await body(req, profileInput)));
