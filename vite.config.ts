import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/** Identifiant du build : commit Vercel, sinon commit local, sinon horodatage. */
const resolveBuildId = (): string => {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return String(Date.now());
  }
};

const buildId = resolveBuildId();

/**
 * ROADMAP PWA-01 : publie `/version.json` avec l'identifiant du build. L'app en
 * cours d'exécution le compare au sien pour proposer « Mettre à jour ».
 */
const appVersionFile = (): Plugin => ({
  name: "app-version-file",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: `${JSON.stringify({ version, buildId })}\n` });
  },
});

export default defineConfig({
  plugins: [react(), appVersionFile()],
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  build: {
    // Cibles de Vite 5, gardées explicitement : celles de Vite 8 excluent les téléphones d'avant 2023.
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
  },
  test: {
    // Logique pure en Node (*.test.ts) ; composants et hooks dans un navigateur simulé
    // (*.test.tsx, en-tête `// @vitest-environment jsdom`, ROADMAP OPS-01).
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "supabase/functions/_shared/**/*.test.ts"],
    setupFiles: ["src/test/setup.ts"],
    // Les dates de l'app sont pensées en heure de Paris.
    env: { TZ: "Europe/Paris" },
  },
});
