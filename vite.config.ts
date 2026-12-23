import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

/** The WASM runtime comes from npm, not from git: copy it next to the model. */
function wasmRuntime(): Plugin {
  const name = "ort-wasm-simd-threaded.wasm",
    from = path.resolve("node_modules/onnxruntime-web/dist", name),
    to = path.resolve("public/ort", name);
  return {
    name: "wasm-runtime",
    buildStart() {
      if (existsSync(to) && statSync(to).size === statSync(from).size) return;
      mkdirSync(path.dirname(to), { recursive: true });
      copyFileSync(from, to);
    },
    // The bundled runtime also references its .wasm; we pass the bytes in, so drop the duplicate.
    generateBundle(_, bundle) {
      for (const f of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(f)) delete bundle[f];
    },
  };
}

// A relative base and hash routes let one build run on any static host.
export default defineConfig({
  base: "./",
  plugins: [wasmRuntime(), react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  worker: { format: "es", plugins: () => [wasmRuntime()] },
  // No data: URLs, so the security policy can stay at 'self'. No preload hints: Safari warns about
  // each one a slow network has not used in time, and the screens are fetched ahead anyway.
  build: { target: "es2022", chunkSizeWarningLimit: 600, assetsInlineLimit: 0, modulePreload: false },
});
