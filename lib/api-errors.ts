type MaybeCodeError = Error & {
  code?: string;
  message: string;
  status?: number;
};

export class APIError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function mapSMBError(error: unknown): APIError {
  const err = error as MaybeCodeError;
  const code = (err?.code ?? "").toUpperCase();
  const message = (err?.message ?? "").toUpperCase();

  if (
    code.includes("LOGON") ||
    code.includes("AUTH") ||
    code.includes("ACCESS_DENIED") ||
    message.includes("STATUS_LOGON_FAILURE") ||
    message.includes("LOGON FAILURE")
  ) {
    return new APIError(401, "Authentication failed. Please check your credentials.");
  }

  if (
    code === "ENOENT" ||
    code.includes("NOT_FOUND") ||
    message.includes("STATUS_OBJECT_NAME_NOT_FOUND") ||
    message.includes("PATH NOT FOUND")
  ) {
    return new APIError(404, "Path not found.");
  }

  if (code === "EACCES" || code === "EPERM" || message.includes("ACCESS DENIED")) {
    return new APIError(403, "Authentication failed. Please check your credentials.");
  }

  if (message.includes("PATH TRAVERSAL") || message.includes("INVALID PATH")) {
    return new APIError(400, err.message);
  }

  if (message.includes("TIMED OUT")) {
    return new APIError(504, "SMB server timed out.");
  }

  return new APIError(err?.status ?? 500, err?.message || "Unexpected SMB error.");
}

export function parsePathFromQuery(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "/";
  }
  return value ?? "/";
}
