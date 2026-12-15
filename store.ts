import type { parse } from "./domain";
export type Batch = ReturnType<typeof parse> & {
  fingerprint: string;
  refs: Map<string, string>;
};
export type Source = { file: Blob; map?: number[]; demo: boolean };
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
  const response = await fetch("/sample.csv");
  if (!response.ok) throw Error();
  return { file: await response.blob(), demo: true };
}
export function read(source: Source) {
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
    worker.postMessage({ ...source, salt });
  });
}
