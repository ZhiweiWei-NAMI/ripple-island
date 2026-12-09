import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  publicDir: false,
  build: {
    write: false,
    target: "es2020",
    reportCompressedSize: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: Infinity,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        assetFileNames: "assets/[name].[ext]",
        entryFileNames: "assets/game.js",
      },
    },
  },
  esbuild: { legalComments: "none" },
});
