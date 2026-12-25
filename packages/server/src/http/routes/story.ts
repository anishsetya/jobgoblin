// Your story: GET/POST /api/story, PUT /api/story/:id, POST /api/story/:id/confirm and /reject, and
// POST /api/story/confirm, /reject and /restore to confirm, leave out or bring back several items at once,
// GET /api/story/checks for the lines that need a look (#86), and the story interview (#54):
// GET /api/story/interview, PUT /api/story/:id/interview, POST /api/story/interview/run.
import {
  AddStoryItemRequest,
  EditStoryItemRequest,
  RestoreStoryItemsRequest,
  StartStoryRunRequest,
  StoryInterviewAnswers,
  StoryItemIdsRequest,
} from "@jobgoblin/schemas";
import { Hono } from "hono";
import type { ServerContext } from "../../context";
import {
  addStoryItem,
  confirmStoryItem,
  confirmStoryItems,
  editStoryItem,
  listStory,
  rejectStoryItem,
  rejectStoryItems,
  restoreStoryItems,
} from "../../services/story";
import { listStoryChecks } from "../../services/storyChecks";
import { listInterviews, saveInterviewAnswers, startStoryRun } from "../../services/storyInterview";
import { parseJsonBody } from "../validation";

export function storyRoutes(ctx: ServerContext): Hono {
  const routes = new Hono();

  routes.get("/story", (c) => c.json(listStory(ctx)));
  routes.post("/story", async (c) => c.json(addStoryItem(ctx, await parseJsonBody(c, AddStoryItemRequest))));
  routes.get("/story/checks", (c) => c.json(listStoryChecks(ctx)));
  routes.post("/story/confirm", async (c) => {
    const request = await parseJsonBody(c, StoryItemIdsRequest);
    return c.json(confirmStoryItems(ctx, request.ids));
  });
  routes.post("/story/reject", async (c) => {
    const request = await parseJsonBody(c, StoryItemIdsRequest);
    return c.json(rejectStoryItems(ctx, request.ids));
  });
  routes.post("/story/restore", async (c) => {
    const request = await parseJsonBody(c, RestoreStoryItemsRequest);
    return c.json(restoreStoryItems(ctx, request.items));
  });
  routes.get("/story/interview", (c) => c.json(listInterviews(ctx)));
  routes.put("/story/:id/interview", async (c) => {
    return c.json(saveInterviewAnswers(ctx, c.req.param("id"), await parseJsonBody(c, StoryInterviewAnswers)));
  });
  routes.post("/story/interview/run", async (c) => {
    const request = await parseJsonBody(c, StartStoryRunRequest);
    return c.json(startStoryRun(ctx, request.itemIds));
  });
  routes.put("/story/:id", async (c) => {
    return c.json(editStoryItem(ctx, c.req.param("id"), await parseJsonBody(c, EditStoryItemRequest)));
  });
  routes.post("/story/:id/confirm", (c) => c.json(confirmStoryItem(ctx, c.req.param("id"))));
  routes.post("/story/:id/reject", (c) => c.json(rejectStoryItem(ctx, c.req.param("id"))));

  return routes;
}
