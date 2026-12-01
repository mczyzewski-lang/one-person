/**
 * Person segmentation for background blur and replacement. Runs entirely on the
 * device (MediaPipe selfie segmenter; model and runtime are served from /public),
 * so no frame of the recording leaves the browser.
 */
type Segmenter = { segmentForVideo(v: HTMLVideoElement, ts: number): { confidenceMasks?: { width: number; height: number; getAsFloat32Array(): Float32Array }[]; close(): void } };
let loading: Promise<Segmenter> | null = null;

export function getSegmenter(): Promise<Segmenter> {
  loading ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe");
    const make = (delegate: "GPU" | "CPU") => ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: "/models/selfie_segmenter.tflite", delegate }, runningMode: "VIDEO", outputCategoryMask: false, outputConfidenceMasks: true });
    // The GPU path is much faster; some devices and headless browsers only have the CPU one.
    return (await make("GPU").catch(() => make("CPU"))) as unknown as Segmenter;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

/** Writes the person mask (opaque where the person is) of the current video frame into `out`. */
export function personMask(seg: Segmenter, video: HTMLVideoElement, out: HTMLCanvasElement): boolean {
  if (video.readyState < 2 || !video.videoWidth) return false;
  const res = seg.segmentForVideo(video, performance.now());
  const m = res.confidenceMasks?.[0];
  if (!m) { res.close(); return false; }
  const f = m.getAsFloat32Array();
  if (out.width !== m.width || out.height !== m.height) { out.width = m.width; out.height = m.height; }
  const ctx = out.getContext("2d")!;
  const img = ctx.createImageData(m.width, m.height), d = img.data;
  // Soft threshold: sure pixels are solid, the edge fades instead of flickering.
  for (let i = 0; i < f.length; i++) { const a = (f[i] - 0.3) / 0.35; d[i * 4 + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255; }
  ctx.putImageData(img, 0, 0);
  res.close();
  return true;
}
