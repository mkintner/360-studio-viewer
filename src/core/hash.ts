import { createSHA256 } from 'hash-wasm';

export async function hashBlob(blob: Blob, signal?: AbortSignal): Promise<string> {
  const hash = await createSHA256();
  const reader = blob.stream().getReader();
  try {
    while (true) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) return hash.digest();
      hash.update(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
