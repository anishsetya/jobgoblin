// Changes to the person's master resume preferences, as pure functions: pin or unpin a line, hide or show it,
// and move it up or down within its list. Each returns new preferences for PUT /api/master-resume/preferences.
// The server ranks everything else (#55).
import type { MasterPreferences } from "@jobgoblin/schemas";

export function togglePin(preferences: MasterPreferences, itemId: string): MasterPreferences {
  const isPinned = preferences.pinned.includes(itemId);
  return {
    ...preferences,
    pinned: isPinned ? preferences.pinned.filter((id) => id !== itemId) : [...preferences.pinned, itemId],
    hidden: preferences.hidden.filter((id) => id !== itemId),
  };
}

export function hide(preferences: MasterPreferences, itemId: string): MasterPreferences {
  return {
    ...preferences,
    pinned: preferences.pinned.filter((id) => id !== itemId),
    hidden: preferences.hidden.includes(itemId) ? preferences.hidden : [...preferences.hidden, itemId],
  };
}

export function show(preferences: MasterPreferences, itemId: string): MasterPreferences {
  return { ...preferences, hidden: preferences.hidden.filter((id) => id !== itemId) };
}

// Moves one line within the list as it is shown now, and saves the whole shown order, so what the person sees
// is what stays: lines they never touched keep the place they had.
export function move(
  preferences: MasterPreferences,
  orderKey: string,
  shownIds: readonly string[],
  itemId: string,
  direction: "up" | "down",
): MasterPreferences {
  const from = shownIds.indexOf(itemId);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= shownIds.length) return preferences;
  const order = [...shownIds];
  order.splice(from, 1);
  order.splice(to, 0, itemId);
  return { ...preferences, order: { ...preferences.order, [orderKey]: order } };
}
