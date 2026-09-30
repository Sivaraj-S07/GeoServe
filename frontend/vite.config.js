import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,
    proxy: {
      "/api":       { target: "http://localhost:5000", changeOrigin: true },
      "/uploads":   { target: "http://localhost:5000", changeOrigin: true },
      "/socket.io": { target: "http://localhost:5000", changeOrigin: true, ws: true },
    },
  },

  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    minify: "esbuild",
    cssMinify: true,
    target: "es2020",
    rollupOptions: {
      output: {
        entryFileNames:  "assets/[name]-[hash].js",
        chunkFileNames:  "assets/[name]-[hash].js",
        assetFileNames:  "assets/[name]-[hash][extname]",
        manualChunks(id) {
          if (id.includes("node_modules/react") ||
              id.includes("node_modules/react-dom") ||
              id.includes("node_modules/react-router-dom")) {
            return "vendor-react";
          }
          // NOTE: Google Maps loads from Google's CDN at runtime (utils/googleMaps.js);
          // the Leaflet fallback map also loads from CDN (LeafletMapView.jsx).
          // Only the small @googlemaps/markerclusterer package is bundled.
          if (id.includes("node_modules/i18next") ||
              id.includes("node_modules/react-i18next") ||
              id.includes("node_modules/i18next-browser-languagedetector")) {
            return "vendor-i18n";
          }
          if (id.includes("node_modules/axios")) {
            return "vendor-axios";
          }
        },
      },
    },
  },

  envPrefix: "VITE_",

  // Optimize dependency pre-bundling for faster dev server startup
  optimizeDeps: {
    include: ["react", "react-dom", "react-router-dom", "axios", "i18next", "react-i18next"],
  },
});
