import { Decompress } from './vendor/fzstd/index.mjs';

/** Decode a versioned engine file as it arrives so WebAssembly compilation can overlap the network. */
export function wasmResponse(response, expectedSize, onStreamError) {
  if (!response.ok || !response.body || !Number.isSafeInteger(expectedSize) || expectedSize <= 0) {
    throw new Error('Engine stream is unavailable');
  }
  let written = 0;
  let output;
  const decoder = new Decompress(chunk => {
    written += chunk.length;
    if (written > expectedSize) throw new Error('Engine exceeds its expected size');
    if (chunk.length) output.enqueue(chunk);
  });
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      output = controller;
      decoder.push(chunk);
    },
    flush(controller) {
      output = controller;
      decoder.push(new Uint8Array(), true);
      if (written !== expectedSize) throw new Error('Engine transfer is incomplete');
    },
  }));
  const reader = stream.getReader();
  const checked = new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        onStreamError(error);
        controller.error(error);
      }
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  return new Response(checked, {
    headers: { 'content-type': 'application/wasm', 'content-length': String(expectedSize) },
  });
}
