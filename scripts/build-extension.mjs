import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");

function ensureIcons() {
  const icon128 = path.join(rootDir, "public", "icons", "icon-128.png");
  if (!fs.existsSync(icon128)) {
    execFileSync(process.execPath, [path.join(__dirname, "generate-icons.mjs")], {
      stdio: "inherit",
    });
  }
}

function copyStaticAssets() {
  fs.copyFileSync(
    path.join(rootDir, "src", "sandbox", "preview-sandbox.html"),
    path.join(distDir, "preview-sandbox.html"),
  );
  fs.copyFileSync(
    path.join(rootDir, "public", "manifest.json"),
    path.join(distDir, "manifest.json"),
  );

  const srcIcons = path.join(rootDir, "public", "icons");
  const destIcons = path.join(distDir, "icons");
  fs.mkdirSync(destIcons, { recursive: true });
  for (const file of fs.readdirSync(srcIcons)) {
    if (file.endsWith(".png")) {
      fs.copyFileSync(path.join(srcIcons, file), path.join(destIcons, file));
    }
  }
}

function verifyDist() {
  const required = [
    "manifest.json",
    "background.js",
    "content.js",
    "sidepanel.html",
    "preview-sandbox.html",
    "icons/icon-16.png",
    "icons/icon-32.png",
    "icons/icon-48.png",
    "icons/icon-128.png",
  ];

  console.log("\n=== Extension dist/ verification ===");
  for (const rel of required) {
    const full = path.join(distDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing required build artifact: dist/${rel}`);
    }
    const size = fs.statSync(full).size;
    console.log(`  OK  dist/${rel} (${(size / 1024).toFixed(2)} KB)`);
  }

  const contentBundle = fs.readFileSync(path.join(distDir, "content.js"), "utf8");
  if (/^\s*import\s+/m.test(contentBundle)) {
    throw new Error("dist/content.js must be a self-contained IIFE without top-level import statements.");
  }
}

async function run() {
  ensureIcons();

  console.log("[1/3] Building Side Panel UI (HTML/React/Tailwind)...");
  await build({
    root: rootDir,
    configFile: false,
    base: "./",
    publicDir: false,
    plugins: [react(), tailwindcss()],
    build: {
      outDir: "dist",
      emptyOutDir: true,
      rollupOptions: {
        input: {
          sidepanel: path.resolve(rootDir, "sidepanel.html"),
        },
      },
    },
  });

  console.log("[2/3] Building Background Service Worker (ES bundle)...");
  await build({
    root: rootDir,
    configFile: false,
    publicDir: false,
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    build: {
      outDir: "dist",
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, "src/background/index.ts"),
        formats: ["es"],
        fileName: () => "background.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log("[3/3] Building Content Script (self-contained IIFE)...");
  await build({
    root: rootDir,
    configFile: false,
    publicDir: false,
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    build: {
      outDir: "dist",
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, "src/content/index.ts"),
        name: "AiXRayContent",
        formats: ["iife"],
        fileName: () => "content.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  copyStaticAssets();
  verifyDist();
}

run().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
