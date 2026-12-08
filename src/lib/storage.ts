import "server-only";
import { put, get, del } from "@vercel/blob";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";

/**
 * Photo storage: private Vercel Blob in production; local ./.data folder in development
 * when BLOB_READ_WRITE_TOKEN isn't configured.
 */
const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL_DIR = path.join(process.cwd(), ".data", "photos");

export async function savePhoto(pathname: string, data: ArrayBuffer, contentType = "image/jpeg") {
  if (blobEnabled()) {
    const r = await put(pathname, Buffer.from(data), { access: "private", contentType, addRandomSuffix: false, allowOverwrite: true });
    return r.pathname;
  }
  if (process.env.VERCEL) throw new Error("Photo storage is not configured (BLOB_READ_WRITE_TOKEN missing)");
  const file = path.join(LOCAL_DIR, pathname);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(data));
  return pathname;
}

export async function readPhoto(pathname: string): Promise<{ body: ReadableStream<Uint8Array> | Buffer; contentType: string } | null> {
  if (blobEnabled()) {
    const r = await get(pathname, { access: "private" });
    if (!r || r.statusCode !== 200) return null;
    return { body: r.stream, contentType: r.blob.contentType || "image/jpeg" };
  }
  try {
    return { body: await readFile(path.join(LOCAL_DIR, pathname)), contentType: "image/jpeg" };
  } catch {
    return null;
  }
}

export async function deletePhotos(pathnames: string[]) {
  if (!pathnames.length) return;
  if (blobEnabled()) return del(pathnames);
  await Promise.all(pathnames.map((p) => rm(path.join(LOCAL_DIR, p), { force: true })));
}
