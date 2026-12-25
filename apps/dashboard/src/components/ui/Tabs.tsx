// Tabs on Radix, which handles the keyboard (arrow keys between tabs) and the ARIA roles.
import * as RadixTabs from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const Tabs = RadixTabs.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof RadixTabs.List>) {
  return <RadixTabs.List className={cn("mb-6 flex max-w-full w-fit gap-1.5 overflow-x-auto rounded-panel bg-surface p-1 shadow-card", className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        "min-h-11 cursor-pointer rounded-full px-4.5 text-sm font-semibold whitespace-nowrap text-soft hover:bg-surface-muted",
        "data-[state=active]:bg-ink data-[state=active]:font-bold data-[state=active]:text-page",
        className,
      )}
      {...props}
    />
  );
}

export const TabsContent = RadixTabs.Content;
