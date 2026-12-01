// The master resume (Profile > Main resume): GET /api/master-resume and PUT /api/master-resume/preferences.
import { MasterPreferences } from "@jobgoblin/schemas";
import { Hono } from "hono";
import type { ServerContext } from "../../context";
import { getMasterResumeView, updateMasterPreferences } from "../../services/masterResume";
import { parseJsonBody } from "../validation";

export function masterResumeRoutes(ctx: ServerContext): Hono {
  const routes = new Hono();

  routes.get("/master-resume", (c) => c.json(getMasterResumeView(ctx)));
  routes.put("/master-resume/preferences", async (c) => {
    const preferences = await parseJsonBody(c, MasterPreferences);
    return c.json(updateMasterPreferences(ctx, preferences));
  });

  return routes;
}
