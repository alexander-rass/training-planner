export function nextAvailableId(base: string, existingIds: string[]): string {
  const ids = new Set(existingIds);
  let id = base;
  let suffix = 2;
  while (ids.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  return id;
}
