export function normalizeBrowserPath(input?: string): string {
  const raw = (input ?? "/").trim();
  const withLeadingSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const pieces = withLeadingSlash.split("/").filter(Boolean);
  const output: string[] = [];

  for (const piece of pieces) {
    if (piece === ".") {
      continue;
    }
    if (piece === "..") {
      output.pop();
      continue;
    }
    output.push(piece);
  }

  return `/${output.join("/")}`;
}

export function joinBrowserPath(base: string, name: string): string {
  return normalizeBrowserPath(`${base.replace(/\/$/, "")}/${name}`);
}

export function sanitizeTestIdSegment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
}
