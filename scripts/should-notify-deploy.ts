// Usage (CI) : node scripts/should-notify-deploy.ts <version précédente>
// Affiche « true » si la mise à jour doit être annoncée aux membres, « false » sinon (ROADMAP OPS-05).
// Node 22.18+ exécute ce fichier TypeScript directement (types retirés à la volée).
import { readFileSync } from "node:fs";
import { shouldNotifyDeploy } from "../src/services/releaseNotes.ts";

const previousVersion = process.argv[2] ?? "";
const { version: currentVersion } = JSON.parse(readFileSync("package.json", "utf-8")) as { version: string };
const whatsNew = readFileSync("WHATS_NEW.md", "utf-8");

console.log(shouldNotifyDeploy(whatsNew, previousVersion, currentVersion) ? "true" : "false");
