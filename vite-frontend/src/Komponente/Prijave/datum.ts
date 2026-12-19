// npr. "14. pro 2026. 10:30"
export function formatirajDatum(datum: string): string {
  return new Date(datum).toLocaleString("hr-HR", { dateStyle: "medium", timeStyle: "short" });
}
