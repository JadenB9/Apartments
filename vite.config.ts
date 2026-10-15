import { defineConfig, type Plugin, type ResolvedConfig } from "vite";
import preact from "@preact/preset-vite";
import { compression } from "vite-plugin-compression2";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const PUBLIC_DIR = "public";
// The three files loadCore() needs before anything shows; preloaded from the
// HTML so they start downloading alongside the scripts.
const CORE_DATA = ["data/categories.json", "data/towns.json", "data/apartments.json"];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

// Copies public/ into the build itself so the baked dataset can carry a
// content hash in its file name (data/food-1a2b3c4d.json). j4den.com serves
// /apartments/data/* with a year-long cache, so the name has to change when
// the data does; the source files in public/data keep their plain names.
// Everything else in public/ (the glyph files) is copied as is. The app reads
// the built names through the "virtual:data-files" module.
function hashedPublicDir(): Plugin {
  const VIRTUAL = "virtual:data-files";
  let building = false;
  let base = "/";
  // public path -> built path, e.g. "data/food.json" -> "data/food-1a2b3c4d.json"
  const files = new Map<string, string>();

  return {
    name: "hashed-public-dir",
    config(_config, env) {
      building = env.command === "build";
      return building ? { build: { copyPublicDir: false } } : {};
    },
    configResolved(config: ResolvedConfig) {
      base = config.base;
    },
    buildStart() {
      files.clear();
      for (const p of walk(PUBLIC_DIR)) {
        const rel = relative(PUBLIC_DIR, p).split(sep).join("/");
        let out = rel;
        if (building) {
          const source = readFileSync(p);
          if (rel.startsWith("data/") && rel.endsWith(".json")) {
            const hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
            out = rel.replace(/\.json$/, `-${hash}.json`);
          }
          this.emitFile({ type: "asset", fileName: out, source });
        }
        files.set(rel, out);
      }
    },
    resolveId(id) {
      if (id === VIRTUAL) return "\0" + VIRTUAL;
    },
    load(id) {
      if (id === "\0" + VIRTUAL) {
        return `export default ${JSON.stringify(Object.fromEntries(files))};`;
      }
    },
    transformIndexHtml: {
      order: "post",
      handler() {
        if (!building) return [];
        return CORE_DATA.map((f) => ({
          tag: "link",
          attrs: { rel: "preload", href: base + (files.get(f) ?? f), as: "fetch", crossorigin: true },
          injectTo: "head" as const,
        }));
      },
    },
  };
}

// Fast static SPA: Preact + pre-compressed assets (gzip + brotli).
export default defineConfig({
  plugins: [
    preact(),
    hashedPublicDir(),
    compression({ algorithm: "gzip", exclude: [/\.(br)$/, /\.(gz)$/] }),
    compression({ algorithm: "brotliCompress", exclude: [/\.(br)$/, /\.(gz)$/] }),
  ],
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          maplibre: ["maplibre-gl"],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
