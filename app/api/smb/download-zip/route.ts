import { PassThrough, Readable } from "stream";
import archiver from "archiver";
import { NextRequest, NextResponse } from "next/server";
import { APIError, mapSMBError } from "@/lib/api-errors";
import { normalizeClientPath, toSmbPath } from "@/lib/path-utils";
import { SMBClient } from "@/lib/smb-client";
import { isSoftDeleted } from "@/lib/soft-delete";

type ZipBody = {
  paths?: string[];
};

export async function POST(request: NextRequest): Promise<Response> {
  const client = new SMBClient();

  try {
    const body = (await request.json()) as ZipBody;
    const incoming = Array.isArray(body.paths) ? body.paths : [];
    if (incoming.length === 0) {
      return NextResponse.json({ error: "At least one path is required." }, { status: 400 });
    }

    const normalized = incoming.map((value) => normalizeClientPath(value));

    for (const path of normalized) {
      if (isSoftDeleted(path)) {
        throw new APIError(404, "Path not found.");
      }
      const exists = await client.exists(toSmbPath(path));
      if (!exists) {
        throw new APIError(404, "Path not found.");
      }
    }

    const output = new PassThrough();
    const archive = archiver("zip", { zlib: { level: 9 } });

    archive.on("error", () => output.destroy());
    output.on("close", () => client.disconnect());
    output.on("end", () => client.disconnect());
    output.on("error", () => client.disconnect());

    archive.pipe(output);

    for (const path of normalized) {
      const stream = await client.createReadStream(toSmbPath(path));
      archive.append(stream, { name: path.replace(/^\//, "") });
    }

    void archive.finalize();

    return new Response(Readable.toWeb(output as unknown as Readable) as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="archive.zip"',
        "Transfer-Encoding": "chunked",
      },
    });
  } catch (error) {
    client.disconnect();
    const mapped = error instanceof APIError ? error : mapSMBError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
