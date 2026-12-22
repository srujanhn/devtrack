import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "./env";
import { HttpError, badRequest, forbidden, unauthorized } from "./errors";
import { SESSION_COOKIE } from "./constants";
import { userFromToken, type SessionUser } from "./session";

type Params = Record<string, string>;
type RouteContext<P extends Params> = { params: Promise<P> };
type Result = Response | object;

function assertSameOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) return; // Not a browser, so there is no cookie to abuse.
  const allowed = [new URL(env().APP_URL).host, req.headers.get("host")];
  if (!URL.canParse(origin) || !allowed.includes(new URL(origin).host)) {
    throw forbidden("This request came from another site.");
  }
}

function toResponse(result: Result): Response {
  return result instanceof Response ? result : NextResponse.json(result);
}

function toError(error: unknown): Response {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? "That input isn't valid." }, { status: 400 });
  }
  console.error(error);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** A route anyone can call. */
export function publicRoute<P extends Params = Params>(
  handler: (args: { req: NextRequest; params: P }) => Promise<Result>,
) {
  return async (req: NextRequest, context: RouteContext<P>): Promise<Response> => {
    try {
      assertSameOrigin(req);
      return toResponse(await handler({ req, params: await context.params }));
    } catch (error) {
      return toError(error);
    }
  };
}

/** A route that needs a signed-in user. */
export function userRoute<P extends Params = Params>(
  handler: (args: { req: NextRequest; params: P; user: SessionUser }) => Promise<Result>,
) {
  return publicRoute<P>(async ({ req, params }) => {
    const user = await userFromToken(req.cookies.get(SESSION_COOKIE)?.value);
    if (!user) throw unauthorized();
    return handler({ req, params, user });
  });
}

export async function body<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.output<T>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("Expected a JSON body.");
  }
  return schema.parse(json);
}

export const query = <T extends z.ZodType>(req: NextRequest, schema: T): z.output<T> =>
  schema.parse(Object.fromEntries(req.nextUrl.searchParams));

export const clientIp = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
