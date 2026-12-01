/** The available Western Sahara flag belongs to one side of the dispute, so none is shown. */
const WITHOUT_FLAG = new Set(["EH"]);

export function hasFlag(iso2: string | null): iso2 is string {
  return iso2 !== null && !WITHOUT_FLAG.has(iso2);
}
