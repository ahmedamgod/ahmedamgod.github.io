// PNG re-encoder: keeps PNG, reduces colors (lossy quantization) with UPNG.js.
self.window = self; // UPNG.js looks for window.pako
importScripts("lib/pako.min.js", "lib/UPNG.js");
self.onmessage = e => {
  const { id, buf, w, h, colors } = e.data;
  try {
    const out = UPNG.encode([buf], w, h, colors);
    self.postMessage({ id, out }, [out]);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
