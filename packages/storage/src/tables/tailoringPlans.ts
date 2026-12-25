// Table `tailoring_plans`: the latest tailoring plan of each application, the run's reading of the whole
// posting that every draft is checked against. Recording a plan again replaces the earlier one.
// Spec: ARCHITECTURE.md sections 7 and 8.4 (tailoring plan).
import { TailoringPlan, TailoringPlanContent } from "@jobgoblin/schemas";
import type { Database } from "../database";
import { jsonColumn, toJson } from "../rows";

export function saveTailoringPlan(db: Database, plan: TailoringPlan): void {
  const valid = TailoringPlan.parse(plan);
  const content = TailoringPlanContent.parse(valid);
  db.sqlite
    .prepare(
      `INSERT INTO tailoring_plans (application_id, plan, created_at) VALUES (?, ?, ?)
       ON CONFLICT (application_id) DO UPDATE SET plan = excluded.plan, created_at = excluded.created_at`,
    )
    .run(valid.applicationId, toJson(content), valid.createdAt);
}

export function getTailoringPlan(db: Database, applicationId: string): TailoringPlan | null {
  const row = db.sqlite.prepare("SELECT plan, created_at FROM tailoring_plans WHERE application_id = ?").get(applicationId);
  if (row === undefined) return null;
  const content = TailoringPlanContent.parse(jsonColumn(row, "plan"));
  return TailoringPlan.parse({ ...content, applicationId, createdAt: row.created_at });
}
