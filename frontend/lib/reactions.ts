import type { ReactionSummary, ReactionType } from "./api/types";

export function applyReaction(current: ReactionSummary, type: ReactionType, active: boolean): ReactionSummary {
  if (current.mine.includes(type) === active) return current;
  return {
    ...current,
    [type]: Math.max(0, current[type] + (active ? 1 : -1)),
    mine: active ? [...current.mine, type] : current.mine.filter(value => value !== type),
  };
}
