// An application's status as a label, in the color of its family: still to do, waiting on the person, sent and
// waiting on the employer, interviewing (or better), or closed.
import type { ApplicationStatus } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { Badge } from "./ui/Badge";

const TONE_OF_STATUS = {
  Found: "status-todo",
  Scored: "status-todo",
  "Long shot": "status-todo",
  Tailored: "status-todo",
  "Awaiting approval": "status-waiting",
  Approved: "status-waiting",
  Filling: "status-waiting",
  "Needs your input": "status-waiting",
  Applied: "status-sent",
  OA: "status-interviewing",
  "Phone screen": "status-interviewing",
  Onsite: "status-interviewing",
  Offer: "status-interviewing",
  Accepted: "status-interviewing",
  "Skipped (low fit)": "status-closed",
  Skipped: "status-closed",
  Rejected: "status-closed",
  Ghosted: "status-closed",
  Withdrawn: "status-closed",
  Declined: "status-closed",
} as const satisfies Record<ApplicationStatus, string>;

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const { t } = useTranslation();
  return <Badge tone={TONE_OF_STATUS[status]}>{t(`common:status.${status}`)}</Badge>;
}
