import { query, userRoute } from "@/lib/api";
import { toCsv } from "@/lib/csv";
import { canManage } from "@/lib/permissions";
import { rangeQuery } from "@/lib/validation";
import { forbidden } from "@/lib/errors";
import { teamAccess } from "@/services/access";
import { timeExport } from "@/services/time";

/** Without a userId this is the whole team, which only admins may download. */
export const GET = userRoute<{ teamId: string }>(async ({ req, params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId);
  const { from, to, userId } = query(req, rangeQuery);
  if (userId !== user.id && !canManage(role)) throw forbidden("Only team admins can see other people's timesheets.");
  const rows = await timeExport(params.teamId, userId, from, to);
  const csv = toCsv([
    ["Date", "Person", "Project", "Task", "Title", "Hours"],
    ...rows.map((row) => [row.date, row.person, row.project, row.ref, row.title, Math.round(row.minutes / 0.6) / 100]),
  ]);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="timesheet-${from}-to-${to}.csv"`,
    },
  });
});
