// supabase/functions/csp-report/index.ts
//
// Reçoit les rapports de violation de la politique de sécurité du contenu (CSP) envoyés
// par les navigateurs (directive `report-uri` de `vercel.json`, ROADMAP SEC-02).
// Tant que la CSP est en `Report-Only`, ces rapports disent ce qu'elle bloquerait : on les
// lit dans les journaux de la fonction avant de passer la CSP en mode bloquant.
//
// Pas d'authentification possible (le navigateur envoie le rapport tout seul) : la fonction
// n'écrit rien en base, limite la taille du corps et ne journalise que des champs utiles,
// adresses sans paramètres ni fragment (pas de jeton ni de donnée personnelle dans les logs).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_FIELD_LENGTH = 200;

/** Garde l'origine et le chemin d'une adresse ; les mots-clés CSP (`inline`, `eval`, `data`…) restent tels quels. */
const sanitizeUrl = (value: unknown): string | null => {
  if (typeof value !== "string" || value === "") return null;
  try {
    const url = new URL(value);
    if (url.protocol === "data:" || url.protocol === "blob:") return url.protocol;
    return `${url.origin}${url.pathname}`.slice(0, MAX_FIELD_LENGTH);
  } catch {
    return value.slice(0, MAX_FIELD_LENGTH);
  }
};

const sanitizeText = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value.slice(0, MAX_FIELD_LENGTH) : null);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  if (req.method !== "POST") return new Response(null, { status: 405 });

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return new Response(null, { status: 413 });

  let report: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(raw) as { "csp-report"?: Record<string, unknown> };
    report = parsed["csp-report"] ?? {};
  } catch {
    return new Response(null, { status: 400 });
  }

  console.warn(
    JSON.stringify({
      level: "warn",
      event: "csp-violation",
      directive: sanitizeText(report["effective-directive"] ?? report["violated-directive"]),
      blocked: sanitizeUrl(report["blocked-uri"]),
      document: sanitizeUrl(report["document-uri"]),
      source: sanitizeUrl(report["source-file"]),
      line: typeof report["line-number"] === "number" ? report["line-number"] : null,
      disposition: sanitizeText(report["disposition"]),
    })
  );

  return new Response(null, { status: 204 });
});
