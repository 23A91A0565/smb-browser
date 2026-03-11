import { NextRequest, NextResponse } from "next/server";
import { APIError, mapSMBError } from "@/lib/api-errors";
import { joinClientPath, normalizeClientPath, toSmbPath } from "@/lib/path-utils";
import { SMBClient } from "@/lib/smb-client";
import { clearSoftDeleted } from "@/lib/soft-delete";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const client = new SMBClient();

  try {
    const queryPath = request.nextUrl.searchParams.get("path") || "/";
    const destinationDir = normalizeClientPath(queryPath);

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new APIError(400, "No file received.");
    }

    const destinationPath = joinClientPath(destinationDir, file.name);
    const smbPath = toSmbPath(destinationPath);

    const buffer = Buffer.from(await file.arrayBuffer());
    await client.writeFile(smbPath, buffer);
    clearSoftDeleted(destinationPath);

    return NextResponse.json(
      {
        success: true,
        message: "File uploaded successfully.",
        filePath: destinationPath,
      },
      { status: 201 }
    );
  } catch (error) {
    const mapped = error instanceof APIError ? error : mapSMBError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  } finally {
    client.disconnect();
  }
}
