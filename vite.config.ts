import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// `base: "./"` keeps asset URLs relative, so the same build works on
// GitHub Pages (/quaternion2euler/) and when opened from disk.
// `--mode single` inlines everything into one index.html (used for previews).
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [viteSingleFile()] : [],
  build: {
    outDir: mode === "single" ? "dist-single" : "dist",
    chunkSizeWarningLimit: 800,
  },
}));
