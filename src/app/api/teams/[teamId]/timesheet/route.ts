import { body, query, userRoute } from "@/lib/api";
import { forbidden, notFound } from "@/lib/errors";
import { canManage } from "@/lib/permissions";
import { rangeQuery, timesheetInput } from "@/lib/validation";
import { taskAccess, teamAccess } from "@/services/access";
import { setTime, timesheet } from "@/services/time";

type Params = { teamId: string };

export const GET = userRoute<Params>(async ({ req, params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId);
  const { from, to, userId = user.id } = query(req, rangeQuery);
  if (userId !== user.id && !canManage(role)) throw forbidden("Only team admins can see other people's timesheets.");
  return { entries: await timesheet(params.teamId, userId, from, to) };
});

/** People only ever change their own time. */
export const PUT = userRoute<Params>(async ({ req, params, user }) => {
  const { taskId, date, minutes } = await body(req, timesheetInput);
  const { project } = await taskAccess(user.id, taskId, "work");
  if (project.teamId !== params.teamId) throw notFound("Task");
  await setTime({ teamId: params.teamId, userId: user.id, taskId, date, minutes });
  return { ok: true };
});
