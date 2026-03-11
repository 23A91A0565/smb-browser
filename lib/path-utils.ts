import path from "path";

export function normalizeClientPath(input?: string): string {
  const raw = (input ?? "/").trim();
  const withLeadingSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const normalized = path.posix.normalize(withLeadingSlash);

  if (!normalized.startsWith("/")) {
    throw new Error("Invalid path.");
  }

  if (normalized.split("/").includes("..")) {
    throw new Error("Path traversal is not allowed.");
  }

  return normalized;
}

export function toSmbPath(normalizedPath: string): string {
  if (normalizedPath === "/") {
    return "";
  }

  return normalizedPath.slice(1).replaceAll("/", "\\");
}

export function joinClientPath(base: string, name: string): string {
  return normalizeClientPath(path.posix.join(base, name));
}

export function basename(clientPath: string): string {
  const trimmed = clientPath.endsWith("/") && clientPath !== "/"
    ? clientPath.slice(0, -1)
    : clientPath;
  return path.posix.basename(trimmed);
}

export function sanitizeTestIdSegment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
}
