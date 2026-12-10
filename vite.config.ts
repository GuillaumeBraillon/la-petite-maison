import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    // Logique pure uniquement (calculs, permissions, mappers) : pas de navigateur simulé.
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Les dates de l'app sont pensées en heure de Paris.
    env: { TZ: "Europe/Paris" },
  },
});
