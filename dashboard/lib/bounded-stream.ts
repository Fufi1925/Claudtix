export const MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;
export function boundedStream(source: ReadableStream<Uint8Array>, limit = MAX_ARCHIVE_BYTES, timeoutMs = 120_000): ReadableStream<Uint8Array> {
  const reader = source.getReader(); let size = 0; let timer: ReturnType<typeof setTimeout>;
  return new ReadableStream({
    start(controller) { timer = setTimeout(() => { void reader.cancel(); controller.error(new Error("Upload timeout")); }, timeoutMs); },
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) { clearTimeout(timer); controller.close(); return; }
        size += value.byteLength;
        if (size > limit) throw new Error("Upload exceeds archive limit");
        controller.enqueue(value);
      } catch { clearTimeout(timer); await reader.cancel(); controller.error(new Error("Upload limit or transport failure")); }
    },
    async cancel(reason) { clearTimeout(timer); await reader.cancel(reason); },
  });
}
