import { NextRequest, NextResponse } from "next/server";
import { APIError, mapSMBError } from "@/lib/api-errors";
import { joinClientPath, normalizeClientPath, toSmbPath } from "@/lib/path-utils";
import { SMBClient } from "@/lib/smb-client";
import { isSoftDeleted } from "@/lib/soft-delete";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = new SMBClient();

  try {
    const queryPath = request.nextUrl.searchParams.get("path") || "/";
    const clientPath = normalizeClientPath(queryPath);
    const smbPath = toSmbPath(clientPath);

    const exists = await client.exists(smbPath);
    if (!exists) {
      throw new APIError(404, "Path not found.");
    }

    const items = await client.listDirectory(smbPath);
    const visibleItems = items.filter((item) => !isSoftDeleted(joinClientPath(clientPath, item.name)));
    return NextResponse.json(visibleItems, { status: 200 });
  } catch (error) {
    const mapped = error instanceof APIError ? error : mapSMBError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  } finally {
    client.disconnect();
  }
}
