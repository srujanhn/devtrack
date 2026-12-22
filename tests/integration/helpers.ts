import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import * as register from "@/app/api/auth/register/route";
import * as invitesAccept from "@/app/api/invites/accept/route";
import * as projectTasks from "@/app/api/projects/[projectId]/tasks/route";
import * as teamsRoute from "@/app/api/teams/route";
import * as teamInvites from "@/app/api/teams/[teamId]/invites/route";
import * as teamProjects from "@/app/api/teams/[teamId]/projects/route";
import type { Role } from "@/lib/constants";
import { SESSION_COOKIE } from "@/lib/constants";

type Handler<P> = (req: NextRequest, context: { params: Promise<P> }) => Promise<Response>;
type Options<P> = {
  as?: Person;
  params?: P;
  body?: unknown;
  query?: Record<string, string>;
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
};

export type Person = { id: string; name: string; email: string; password: string; session: string };

/** Calls a route handler the way the browser would. */
export async function call<P extends Record<string, string>>(handler: Handler<P>, options: Options<P> = {}) {
  const url = new URL("http://localhost:3000/test");
  url.search = new URLSearchParams(options.query).toString();
  const cookies = { ...options.cookies, ...(options.as ? { [SESSION_COOKIE]: options.as.session } : {}) };
  const request = new NextRequest(url, {
    method: options.body === undefined ? "GET" : "POST",
    headers: {
      host: "localhost:3000",
      "x-forwarded-for": randomUUID(),
      cookie: Object.entries(cookies)
        .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
        .join("; "),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await handler(request, { params: Promise.resolve(options.params ?? ({} as P)) });
  const text = await response.clone().text();
  const isJson = response.headers.get("content-type")?.includes("json");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, data: (isJson ? JSON.parse(text) : text) as any, response };
}

export const cookieFrom = (response: Response, name: string) =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0]!)
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);

export async function person(name = "Asha"): Promise<Person> {
  const email = `${name.toLowerCase()}-${randomUUID()}@example.com`;
  const password = "correct horse";
  const { response } = await call(register.POST, { body: { name, email, password } });
  const session = cookieFrom(response, SESSION_COOKIE)!;
  const id = JSON.parse(Buffer.from(session.split(".")[1]!, "base64url").toString()).sub as string;
  return { id, name, email, password, session };
}

export async function team(owner: Person, name = "Platform"): Promise<string> {
  return (await call(teamsRoute.POST, { as: owner, body: { name } })).data.id;
}

export async function join(owner: Person, teamId: string, role: Role, name = "Ben"): Promise<Person> {
  const invite = await call(teamInvites.POST, { as: owner, params: { teamId }, body: { role } });
  const joiner = await person(name);
  await call(invitesAccept.POST, { as: joiner, body: { token: invite.data.url.split("/invite/")[1] } });
  return joiner;
}

export async function project(owner: Person, teamId: string, key = "WEB"): Promise<string> {
  const created = await call(teamProjects.POST, { as: owner, params: { teamId }, body: { name: `Project ${key}`, key } });
  return created.data.id;
}

export async function task(as: Person, projectId: string, input: Record<string, unknown> = {}): Promise<string> {
  const created = await call(projectTasks.POST, { as, params: { projectId }, body: { title: "A task", ...input } });
  return created.data.id;
}
