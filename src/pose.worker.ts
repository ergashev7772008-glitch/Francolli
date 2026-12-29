import { PoseLandmarker } from "@mediapipe/tasks-vision";
import loader from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import binary from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";

// CPU inference runs off the UI thread. Model and WASM are served from this shop.
let model: Promise<PoseLandmarker> | undefined;
self.onmessage = async ({ data }: MessageEvent<ImageBitmap>) => {
  try {
    model ??= PoseLandmarker.createFromOptions(
      {
        wasmLoaderPath: new URL(loader, location.href).href,
        wasmBinaryPath: new URL(binary, location.href).href,
      },
      {
        baseOptions: {
          modelAssetPath: new URL("/models/pose-lite.task", location.href).href,
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        numPoses: 1,
        minPoseDetectionConfidence: 0.38,
        minPosePresenceConfidence: 0.38,
      },
    );
    const pose = (await model).detect(data);
    self.postMessage(pose.landmarks[0] ?? []);
  } catch {
    self.postMessage(null);
  } finally {
    data.close();
  }
};
