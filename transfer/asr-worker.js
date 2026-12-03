/* Sprachnachrichten abtippen: Whisper (small, quantisiert) läuft komplett im Browser.
   Das Modell (~250 MB) wird beim ersten Mal geladen und dann vom Browser zwischengespeichert. */
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2";

env.allowLocalModels = false;
let asr = null;
const load = () => (asr ||= pipeline("automatic-speech-recognition", "Xenova/whisper-small", {
  device: "wasm",
  dtype: "q8",
  progress_callback: (p) => self.postMessage({ type: "progress", status: p.status, file: p.file, loaded: p.loaded, total: p.total }),
}));

let chain = Promise.resolve();
self.onmessage = ({ data }) => {
  chain = chain.then(async () => {
    try {
      const run = await load();
      self.postMessage({ type: "progress", status: "ready" });
      const out = await run(data.audio, { language: "german", task: "transcribe", chunk_length_s: 30, stride_length_s: 5 });
      const text = Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text;
      self.postMessage({ type: "done", id: data.id, text });
    } catch (e) {
      self.postMessage({ type: "error", id: data.id, error: String(e && e.message || e) });
    }
  });
};
