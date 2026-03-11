import { Readable } from "stream";
import mime from "mime-types";
import { NextRequest, NextResponse } from "next/server";
import { APIError, mapSMBError } from "@/lib/api-errors";
import { basename, normalizeClientPath, toSmbPath } from "@/lib/path-utils";
import { SMBClient } from "@/lib/smb-client";
import { isSoftDeleted } from "@/lib/soft-delete";

export async function GET(request: NextRequest): Promise<Response> {
  const client = new SMBClient();

  try {
    const queryPath = request.nextUrl.searchParams.get("path") || "/";
    const clientPath = normalizeClientPath(queryPath);
    const smbPath = toSmbPath(clientPath);

    if (isSoftDeleted(clientPath)) {
      throw new APIError(404, "Path not found.");
    }

    const exists = await client.exists(smbPath);
    if (!exists) {
      throw new APIError(404, "Path not found.");
    }

    const stream = await client.createReadStream(smbPath);
    const filename = basename(clientPath);
    const contentType = mime.lookup(filename) || "application/octet-stream";
    const contentLength = Number(stream.fileSize ?? 0);

    stream.on("close", () => client.disconnect());
    stream.on("end", () => client.disconnect());
    stream.on("error", () => client.disconnect());

    const headers = new Headers();
    headers.set("Content-Type", String(contentType));
    headers.set("Content-Disposition", `attachment; filename="${filename}"`);
    if (contentLength > 0) {
      headers.set("Content-Length", String(contentLength));
    }

    return new Response(Readable.toWeb(stream as unknown as Readable) as unknown as BodyInit, {
      status: 200,
      headers,
    });
  } catch (error) {
    client.disconnect();
    const mapped = error instanceof APIError ? error : mapSMBError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
