import { normalizeClientPath } from "@/lib/path-utils";

const softDeletedPaths = new Set<string>();

export function markSoftDeleted(clientPath: string): void {
  softDeletedPaths.add(normalizeClientPath(clientPath));
}

export function clearSoftDeleted(clientPath: string): void {
  softDeletedPaths.delete(normalizeClientPath(clientPath));
}

export function isSoftDeleted(clientPath: string): boolean {
  return softDeletedPaths.has(normalizeClientPath(clientPath));
}
