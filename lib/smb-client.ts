import SMB2 from "@marsaud/smb2";
import { Readable, Writable } from "stream";

export type SMBListEntry = {
  name: string;
  type: "file" | "directory";
  size: number;
  lastModified: string;
};

type SMBStat = {
  mtime?: Date;
  isDirectory(): boolean;
  size?: number;
  fileSize?: number;
};

export class SMBClient {
  private readonly client: SMB2;
  private static readonly OP_TIMEOUT_MS = 15000;

  constructor() {
    const host = process.env.SMB_HOST;
    const share = process.env.SMB_SHARE;
    const username = process.env.SMB_USERNAME;
    const password = process.env.SMB_PASSWORD;

    if (!host || !share || !username || !password) {
      throw new Error("Missing SMB_* environment variables.");
    }

    this.client = new SMB2({
      share: `\\\\${host}\\${share}`,
      domain: process.env.SMB_DOMAIN ?? "",
      username,
      password,
      port: Number(process.env.SMB_PORT || 445),
      autoCloseTimeout: 0,
    });
  }

  disconnect(): void {
    this.client.disconnect();
  }

  private async withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
    let timeoutHandle: NodeJS.Timeout | undefined;
    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(`SMB operation timed out: ${label}`));
      }, SMBClient.OP_TIMEOUT_MS);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  async exists(smbPath: string): Promise<boolean> {
    return this.withTimeout(this.client.exists(smbPath), `exists ${smbPath}`);
  }

  async stat(smbPath: string): Promise<SMBStat> {
    return (await this.withTimeout(this.client.stat(smbPath), `stat ${smbPath}`)) as SMBStat;
  }

  async listDirectory(smbPath: string): Promise<SMBListEntry[]> {
    const entries = (await this.withTimeout(this.client.readdir(smbPath, { stats: true }), `readdir ${smbPath}`)) as Array<SMBStat & { name: string }>;

    return entries
      .map((entry) => ({
        name: entry.name,
        type: (entry.isDirectory() ? "directory" : "file") as "directory" | "file",
        size: entry.isDirectory() ? 0 : Number(entry.size ?? entry.fileSize ?? 0),
        lastModified: (entry.mtime ?? new Date(0)).toISOString(),
      }))
      .sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === "directory" ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }

  async createReadStream(smbPath: string): Promise<Readable & { fileSize?: number }> {
    return this.withTimeout(this.client.createReadStream(smbPath), `createReadStream ${smbPath}`);
  }

  async createWriteStream(smbPath: string): Promise<Writable> {
    return this.withTimeout(this.client.createWriteStream(smbPath), `createWriteStream ${smbPath}`);
  }

  async writeFile(smbPath: string, data: Buffer): Promise<void> {
    return this.withTimeout(this.client.writeFile(smbPath, data), `writeFile ${smbPath}`);
  }

  async deleteFile(smbPath: string): Promise<void> {
    return this.withTimeout(this.client.unlink(smbPath), `unlink ${smbPath}`);
  }
}
