export type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix + key;
    if (typeof value === "string") {
      result.set(path, value);
    } else {
      for (const [childPath, child] of flatten(value, `${path}.`)) result.set(childPath, child);
    }
  }
  return result;
}

function placeholders(message: string): string {
  const names = [...message.matchAll(/{{\s*([^},\s]+)/g)].map((match) => match[1]);
  return [...new Set(names)].sort().join(", ");
}

/** Returns one readable problem per missing key, empty message or placeholder mismatch. */
export function compareLocales(locales: Record<string, Messages>): string[] {
  const entries = Object.entries(locales).map(
    ([name, messages]) => [name, flatten(messages)] as const,
  );
  const allKeys = [...new Set(entries.flatMap(([, messages]) => [...messages.keys()]))].sort();
  const problems: string[] = [];

  for (const key of allKeys) {
    const variants = new Set<string>();
    for (const [name, messages] of entries) {
      const message = messages.get(key);
      if (message === undefined) {
        problems.push(`${name}: missing key "${key}"`);
      } else if (message.trim() === "") {
        problems.push(`${name}: empty message for "${key}"`);
      } else {
        variants.add(placeholders(message));
      }
    }
    if (variants.size > 1) problems.push(`"${key}": placeholders differ between languages`);
  }

  return problems;
}
