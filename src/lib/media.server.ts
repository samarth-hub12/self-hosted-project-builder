import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { getDatabase } from "./database.server";
import { getCurrentUser } from "./auth.server";

const maxImageBytes = 5 * 1024 * 1024;

function uploadDirectory(): string {
  const configuredPath = process.env["LOCAL_LOOP_UPLOAD_DIR"];
  return configuredPath ? resolve(configuredPath) : resolve(homedir(), ".local/share/local-loop/uploads");
}

function detectImage(bytes: Uint8Array): { extension: string; mime: string } | null {
  if (bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10) {
    return { extension: "png", mime: "image/png" };
  }
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    return { extension: "jpg", mime: "image/jpeg" };
  }
  if (bytes.length >= 12 && Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "RIFF" && Buffer.from(bytes.subarray(8, 12)).toString("ascii") === "WEBP") {
    return { extension: "webp", mime: "image/webp" };
  }
  return null;
}

export async function saveProductImage(file: File): Promise<{ imageUrl: string }> {
  const user = getCurrentUser();
  if (!user || user.role !== "vendor" || !user.vendorId) throw new Error("Sign in with a vendor account to upload photos.");
  if (file.size === 0 || file.size > maxImageBytes) throw new Error("Choose an image up to 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = detectImage(bytes);
  if (!image) throw new Error("Use a JPEG, PNG, or WebP image.");
  const filename = `${randomUUID()}.${image.extension}`;
  const directory = uploadDirectory();
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, filename), bytes, { flag: "wx" });
  return { imageUrl: `/media/${filename}` };
}

export async function readPublicProductImage(filename: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(filename)) return null;
  const row = getDatabase().prepare(`
    SELECT products.image_url AS imageUrl FROM products
    JOIN vendors ON vendors.id = products.vendor_id
    WHERE products.image_url = ? AND vendors.status = 'approved'
      AND products.status IN ('published', 'unavailable')
  `).get(`/media/${filename}`) as { imageUrl: string } | undefined;
  if (!row) return null;
  const extension = filename.split(".").at(-1);
  const mime = extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
  try {
    const bytes = await readFile(resolve(uploadDirectory(), filename));
    return { bytes, mime };
  } catch {
    return null;
  }
}