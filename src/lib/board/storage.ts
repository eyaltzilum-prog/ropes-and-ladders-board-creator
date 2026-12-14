import type { DesignInput } from "./designs.ts";
import type { PhotoAsset, Project } from "./types.ts";

const DB_NAME = "ropes-ladders";
const DB_VERSION = 1;

export const photoBin = new Map<string, Blob>();

export type PhotoMeta = Omit<PhotoAsset, "url">;

export type SessionFile = {
  project: Project;
  photos: PhotoMeta[];
  designs: DesignInput[];
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSession(session: SessionFile): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(["kv", "photos"], "readwrite");
  tx.objectStore("kv").put(session, "session");
  const photos = tx.objectStore("photos");
  const keep = new Set(session.photos.map((p) => p.id));
  const keys = await request(photos.getAllKeys());
  for (const key of keys) {
    if (!keep.has(String(key))) photos.delete(key);
  }
  for (const meta of session.photos) {
    const blob = photoBin.get(meta.id);
    if (blob) photos.put(blob, meta.id);
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadSession(): Promise<SessionFile | null> {
  const db = await openDb();
  const tx = db.transaction(["kv", "photos"], "readonly");
  const session = await request<SessionFile | undefined>(tx.objectStore("kv").get("session"));
  if (!session) {
    db.close();
    return null;
  }
  for (const meta of session.photos) {
    const blob = await request<Blob | undefined>(tx.objectStore("photos").get(meta.id));
    if (blob) photoBin.set(meta.id, blob);
  }
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
  });
  db.close();
  return session;
}

export async function blobFromDataUrl(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
