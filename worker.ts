import { parse } from "./domain";
const digest = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
onmessage = async ({ data: { file, map, salt } }) => {
  try {
    if (file.size > 5000000) throw Error();
    const str = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    const batch = parse(str, map);
    const fingerprint = await digest(
      salt +
        batch.lines
          .map(({ row, ...l }) => JSON.stringify(l))
          .sort()
          .join("\n"),
    );
    const refs = new Map<string, string>();
    if (!batch.errors.length) {
      const keys = [
        ...new Set(batch.lines.map((l) => JSON.stringify([l.store, l.sku]))),
      ];
      for (let i = 0; i < keys.length; i += 128)
        await Promise.all(
          keys
            .slice(i, i + 128)
            .map(async (k) =>
              refs.set(k, (await digest(salt + fingerprint + k)).slice(0, 32)),
            ),
        );
    }
    postMessage({ ...batch, fingerprint, refs });
  } catch {
    postMessage(null);
  }
};
