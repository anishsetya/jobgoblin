// Your story: GET/POST /api/story, PUT /api/story/:id, POST /api/story/:id/confirm and /reject, and
// POST /api/story/confirm to confirm several waiting items at once, and the story interview (#54):
// GET /api/story/interview, PUT /api/story/:id/interview, POST /api/story/interview/run.
import {
  AddStoryItemRequest,
  ConfirmStoryItemsRequest,
  EditStoryItemRequest,
  StartStoryRunRequest,
  StoryInterviewAnswers,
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
} from "../../services/story";
import { listInterviews, saveInterviewAnswers, startStoryRun } from "../../services/storyInterview";
import { parseJsonBody } from "../validation";

export function storyRoutes(ctx: ServerContext): Hono {
  const routes = new Hono();

  routes.get("/story", (c) => c.json(listStory(ctx)));
  routes.post("/story", async (c) => c.json(addStoryItem(ctx, await parseJsonBody(c, AddStoryItemRequest))));
  routes.post("/story/confirm", async (c) => {
    const request = await parseJsonBody(c, ConfirmStoryItemsRequest);
    return c.json(confirmStoryItems(ctx, request.ids));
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
