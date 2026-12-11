// What a list or screen shows when there is nothing in it yet. It says what the space is for and
// invites exactly one action (PRD: "Empty states invite one action").
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type EmptyStateProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
};

export function EmptyState({ title, description, action, headingLevel = 2, className }: EmptyStateProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className={cn("rounded-panel bg-highlight px-6 py-10 text-center", className)}>
      <Heading className="heading-panel">{title}</Heading>
      {description !== undefined && <p className="mx-auto mt-2 max-w-md text-soft">{description}</p>}
      {action !== undefined && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
