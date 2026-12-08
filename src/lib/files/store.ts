import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { AppError } from "../errors";

/**
 * Private file storage. v1 writes to local disk outside public/.
 * Callers depend on this interface only, so an S3 or R2 driver can be added
 * later and selected with STORAGE_DRIVER without changing routes.
 */
export interface FileStore {
  save(data: Buffer): Promise<{ key: string }>;
  read(key: string): Promise<Buffer>;
}

class LocalFileStore implements FileStore {
  constructor(private readonly root: string) {}

  async save(data: Buffer) {
    const key = crypto.randomBytes(16).toString("hex");
    const full = this.safePath(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
    return { key };
  }

  async read(key: string) {
    const full = this.safePath(key);
    try {
      return await fs.readFile(full);
    } catch {
      throw new AppError(404, "This file is missing from storage.");
    }
  }

  private safePath(key: string) {
    if (!/^[a-f0-9]{32}$/.test(key)) {
      throw new AppError(400, "Unknown file.");
    }
    const root = path.resolve(this.root);
    const full = path.resolve(root, key.slice(0, 2), key);
    if (!full.startsWith(root + path.sep)) {
      throw new AppError(400, "Unknown file.");
    }
    return full;
  }
}

let store: FileStore | null = null;

export function getFileStore(): FileStore {
  if (store) return store;
  const driver = process.env.STORAGE_DRIVER || "local";
  if (driver !== "local") {
    throw new Error(
      `Storage driver "${driver}" is not set up. v1 supports STORAGE_DRIVER=local. Add an S3 or R2 FileStore before using another driver.`,
    );
  }
  const configured = process.env.STORAGE_DIR || "./storage";
  const root = path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
  store = new LocalFileStore(root);
  return store;
}

/** Test helper so a process can point at a fresh directory. */
export function resetFileStoreForTests() {
  store = null;
}
