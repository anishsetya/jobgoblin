// The master resume (Profile > Main resume): GET /api/master-resume and PUT /api/master-resume/preferences.
// The layout resumes print in: GET and PUT /api/resume-layout, and POST /api/resume-layout/upload (a multipart upload:
// "file", a PDF whose look is read; its text is not imported).
import { MasterPreferences, UpdateResumeLayoutRequest } from "@jobgoblin/schemas";
import { Hono } from "hono";
import type { ServerContext } from "../../context";
import { getMasterResumeView, updateMasterPreferences } from "../../services/masterResume";
import { chooseResumeLayout, getResumeLayoutView, uploadResumeLook } from "../../services/resumeLayout";
import { invalid } from "../../services/serviceError";
import { MAX_UPLOAD_BYTES } from "../../services/setup";
import { parseJsonBody } from "../validation";

export function masterResumeRoutes(ctx: ServerContext): Hono {
  const routes = new Hono();

  routes.get("/master-resume", (c) => c.json(getMasterResumeView(ctx)));
  routes.put("/master-resume/preferences", async (c) => {
    const preferences = await parseJsonBody(c, MasterPreferences);
    return c.json(updateMasterPreferences(ctx, preferences));
  });
  routes.get("/resume-layout", (c) => c.json(getResumeLayoutView(ctx)));
  routes.put("/resume-layout", async (c) => {
    const { layout } = await parseJsonBody(c, UpdateResumeLayoutRequest);
    return c.json(chooseResumeLayout(ctx, layout));
  });
  routes.post("/resume-layout/upload", async (c) => {
    const file = (await c.req.parseBody()).file;
    if (!(file instanceof File)) throw invalid("invalid-request", "Choose a PDF of your resume.", "Choose the file again.");
    if (file.size > MAX_UPLOAD_BYTES) throw invalid("file-too-large", "That file is larger than 10 MB.", "Choose a smaller PDF.");
    return c.json(await uploadResumeLook(ctx, { fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }));
  });

  return routes;
}
