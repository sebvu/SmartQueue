// Only queue staff can answer the approval prompt, so everyone else keeps the
// screen's other suggestions.
export function visibleSuggestions(canManage: boolean, suggestions: string[]): string[] {
  return canManage
    ? suggestions
    : suggestions.filter((suggestion) => suggestion !== "What needs approval?");
}