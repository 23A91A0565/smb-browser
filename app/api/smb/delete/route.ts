import { NextRequest, NextResponse } from "next/server";
import { APIError, mapSMBError } from "@/lib/api-errors";
import { normalizeClientPath, toSmbPath } from "@/lib/path-utils";
import { SMBClient } from "@/lib/smb-client";
import { clearSoftDeleted, markSoftDeleted } from "@/lib/soft-delete";

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const client = new SMBClient();

  try {
    const queryPath = request.nextUrl.searchParams.get("path");
    const contentType = request.headers.get("content-type") || "";
    let bodyPaths: string[] = [];

    if (!queryPath && contentType.includes("application/json")) {
      const body = await request.json().catch(() => null) as { paths?: string[] } | null;
      if (body?.paths && Array.isArray(body.paths)) {
        bodyPaths = body.paths;
      }
    }

    const rawPaths = queryPath ? [queryPath] : bodyPaths;
    if (rawPaths.length === 0) {
      throw new APIError(400, "Provide a valid path or paths array.");
    }

    for (const rawPath of rawPaths) {
      const clientPath = normalizeClientPath(rawPath);
      const smbPath = toSmbPath(clientPath);
      const exists = await client.exists(smbPath);
      if (!exists) {
        throw new APIError(404, "Path not found.");
      }

      try {
        await client.deleteFile(smbPath);
        clearSoftDeleted(clientPath);
      } catch (deleteError) {
        const code = (deleteError as { code?: string })?.code || "";
        if (code === "STATUS_ACCESS_DENIED" || code === "STATUS_CANNOT_DELETE") {
          // Fallback for SMB shares that deny unlink despite allowing read/write.
          markSoftDeleted(clientPath);
          continue;
        }
        throw deleteError;
      }
    }

    const message = rawPaths.length > 1 ? "Files deleted successfully." : "File deleted successfully.";
    return NextResponse.json({ success: true, message }, { status: 200 });
  } catch (error) {
    const mapped = error instanceof APIError ? error : mapSMBError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  } finally {
    client.disconnect();
  }
}
