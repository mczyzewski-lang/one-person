import "server-only";
import { getSessionUser, type SessionUser } from "./auth";
import { DatabaseNotConfigured } from "./db";
import { json, sameOrigin } from "./guard";

type Handler = (req: Request, user: SessionUser) => Promise<Response>;

/** Wraps a route: same-origin check for mutations, database errors → 503, optional session/role requirement. */
export function route(opts: { auth?: "user" | "admin" | "none"; mutation?: boolean }, handler: (req: Request, user: SessionUser | null) => Promise<Response>) {
  return async (req: Request) => {
    try {
      if (opts.mutation !== false && req.method !== "GET" && !sameOrigin(req)) return json({ error: "forbidden" }, 403);
      const need = opts.auth ?? "user";
      const user = need === "none" ? null : await getSessionUser();
      if (need !== "none" && !user) return json({ error: "unauthorized" }, 401);
      if (need === "admin" && user?.role !== "admin") return json({ error: "forbidden" }, 403);
      return await handler(req, user);
    } catch (e) {
      if (e instanceof DatabaseNotConfigured) return json({ error: "database_not_configured" }, 503);
      console.error("[api]", e);
      return json({ error: "server_error" }, 500);
    }
  };
}
export const authed = (handler: Handler, opts: { auth?: "user" | "admin" } = {}) => route({ auth: opts.auth ?? "user" }, (req, user) => handler(req, user as SessionUser));
export { json };
