import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { inviteInput } from "@/lib/validation";
import { teamAccess } from "@/services/access";
import { createInvite, listInvites } from "@/services/teams";

type Params = { teamId: string };

export const GET = userRoute<Params>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId, "manage");
  return { invites: await listInvites(params.teamId) };
});

/** The link is only ever shown in this response. */
export const POST = userRoute<Params>(async ({ req, params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId, "manage");
  const invite = await createInvite({ id: user.id, role }, params.teamId, await body(req, inviteInput));
  return NextResponse.json(invite, { status: 201 });
});
