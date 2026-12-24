import type { parseFile, ImportOptions } from "./importMap";
export type Batch = ReturnType<typeof parseFile> & {
  fingerprint: string;
  refs: Map<string, string>;
};
export type Source = { file: Blob; map?: number[]; options?: ImportOptions; demo: boolean };
export function storage(value?: Source | null, purge = false) {
  return new Promise<Source | undefined>((resolve, reject) => {
    const req = indexedDB.open("storepilot", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("local");
    req.onerror = req.onblocked = () => reject();
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction(
          "local",
          value === undefined ? "readonly" : "readwrite",
        ),
        table = tx.objectStore("local");
      const op =
        value === undefined
          ? table.get("v1")
          : value
            ? table.put(value, "v1")
            : purge
              ? table.clear()
              : table.delete("v1");
      tx.oncomplete = () => {
        db.close();
        resolve(value === undefined ? op.result : undefined);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject();
      };
    };
  });
}
export async function sample() {
  const response = await fetch("/sample.csv", { priority: "low" });
  if (!response.ok) throw Error();
  return { file: await response.blob(), demo: true };
}
export function read(source: Source | Promise<Source>) {
  return new Promise<Batch>((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e) => {
      worker.terminate();
      if (e.data) resolve(e.data);
      else reject();
    };
    worker.onerror = () => {
      worker.terminate();
      reject();
    };
    let salt = crypto.randomUUID() as string;
    try {
      salt = localStorage.getItem("sp1salt") || salt;
      localStorage.setItem("sp1salt", salt);
    } catch {}
    Promise.resolve(source)
      .then((value) => worker.postMessage({ ...value, salt }))
      .catch(() => {
        worker.terminate();
        reject();
      });
  });
}

async function startSource() {
  let storageError = false;
  const stored = await storage().catch(() => {
    storageError = true;
    return undefined;
  });
  if (!stored) {
    try {
      if (localStorage.getItem("sp1empty")) return { storageError };
    } catch {}
  } else if (
    !(stored.file instanceof Blob) ||
    typeof stored.demo !== "boolean" ||
    (stored.map && !Array.isArray(stored.map))
  )
    throw Error("Invalid local source");
  const batch = await read(stored ?? sample());
  return { batch, demo: stored?.demo ?? true, storageError };
}

// Handle failure even if the app has not mounted yet. Release the initial
// promise on handoff so replacing the file can free its decoded rows.
let pending:
  Promise<Awaited<ReturnType<typeof startSource>> | null> | undefined =
  startSource().catch(() => null);
export function takeSource() {
  const source = pending ?? startSource();
  pending = undefined;
  return source;
}
