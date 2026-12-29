export interface Joint {
  x: number;
  y: number;
  visibility: number;
}
let idle: Worker | undefined;
let expire: number | undefined;

export function releasePose() {
  clearTimeout(expire);
  idle?.terminate();
  idle = undefined;
}

export async function detectPose(image: HTMLImageElement, signal: AbortSignal) {
  const scale = Math.min(
    1,
    768 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const bitmap = await createImageBitmap(image, {
    resizeWidth: Math.max(1, Math.round(image.naturalWidth * scale)),
    resizeHeight: Math.max(1, Math.round(image.naturalHeight * scale)),
  });
  if (signal.aborted) {
    bitmap.close();
    throw Error("cancelled");
  }
  const worker =
    idle ??
    new Worker(new URL("./pose.worker.ts", import.meta.url), {
      type: "module",
    });
  idle = undefined;
  clearTimeout(expire);
  return new Promise<Joint[]>((resolve, reject) => {
    const timeout = window.setTimeout(() => end(null), 32000);
    const abort = () => end(null);
    function end(joints: Joint[] | null) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      worker.onmessage = null;
      worker.onerror = null;
      if (!joints) {
        worker.terminate();
        reject(Error("model"));
        return;
      }
      idle?.terminate();
      idle = worker;
      expire = window.setTimeout(() => {
        worker.terminate();
        if (idle === worker) idle = undefined;
      }, 45000);
      resolve(joints);
    }
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = (e) => end(e.data);
    worker.onerror = () => end(null);
    try {
      worker.postMessage(bitmap, [bitmap]);
    } catch {
      bitmap.close();
      end(null);
    }
  });
}
