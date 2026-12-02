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

export function filterByQuery<T extends { label: string }>(items: T[], query: string): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  return items.filter((item) => item.label.toLowerCase().includes(normalizedQuery));
}

export function replaceReferenceId(
  ids: string[],
  removedId: string,
  replacementId: string,
): string[] {
  const updatedIds: string[] = [];
  for (const id of ids) {
    const updatedId = id === removedId ? replacementId : id;
    if (updatedId && !updatedIds.includes(updatedId)) {
      updatedIds.push(updatedId);
    }
  }
  return updatedIds;
}
