// supabase/functions/notify-deploy/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// Secret partagé avec GitHub Actions (ROADMAP SEC-05) : seul le workflow CI peut
// déclencher la notification « mise à jour disponible » envoyée à tous les membres.
const NOTIFY_DEPLOY_SECRET = Deno.env.get("NOTIFY_DEPLOY_SECRET") ?? "";

/** Comparaison en temps constant pour ne pas révéler le secret par la durée de réponse. */
const secretsMatch = (provided: string, expected: string): boolean => {
  const encoder = new TextEncoder();
  const a = encoder.encode(provided);
  const b = encoder.encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i += 1) {
    diff |= (a[i] ?? 0) ^ b[i];
  }
  return diff === 0;
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  if (!NOTIFY_DEPLOY_SECRET) {
    console.error("NOTIFY_DEPLOY_SECRET n'est pas configuré.");
    return new Response(JSON.stringify({ error: "Server misconfigured" }), { status: 500 });
  }

  if (!secretsMatch(req.headers.get("x-deploy-secret") ?? "", NOTIFY_DEPLOY_SECRET)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const body = (await req.json()) as { source?: string; testUserId?: string };

    const pushBody = body.testUserId
      ? {
          userId: body.testUserId,
          payload: {
            type: "app_updated",
            title: "🏡 Mise à jour disponible (test)",
            body: "Test notify-deploy — tout fonctionne !",
          },
        }
      : {
          topic: "all",
          payload: {
            type: "app_updated",
            title: "🏡 Mise à jour disponible",
            body: "Une nouvelle version de l'application est disponible.",
          },
        };

    // En-tête explicite : send-push reconnaît l'appel interne à la clé service-role.
    // Ne pas dépendre de supabase-js pour l'ajouter (les versions récentes ne le font plus).
    const { error } = await supabase.functions.invoke("send-push", {
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
      body: pushBody,
    });

    if (error) {
      console.error("send-push error:", error);
      return new Response(JSON.stringify({ error: "Failed to send push" }), { status: 500 });
    }

    console.log("Deploy notification sent successfully");
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err) {
    console.error("Unhandled error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), { status: 500 });
  }
});
