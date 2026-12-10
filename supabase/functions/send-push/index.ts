import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import webPush from "npm:web-push@3.6.7";

type NotificationType =
  | "rental_created"
  | "rental_confirmed"
  | "rental_rejected"
  | "rental_completed"
  | "rental_deleted"
  | "rental_paid"
  | "request_pending"
  | "app_updated"
  | "suggestion_posted";

interface NotificationPayload {
  type: NotificationType;
  title: string;
  body: string;
  url?: string;
}

interface SendPushRequest {
  payload?: NotificationPayload;
  userId?: string;
  userIds?: string[];
  /** Emails de membres (members.email) — résolus en auth user IDs côté serveur */
  memberEmails?: string[];
  ownerUserId?: string;
  editorUserId?: string;
  topic?: "admins_and_owner_editors" | "owner" | "all";
  type?: NotificationType;
  firstName?: string;
  startDate?: string;
  endDate?: string;
  url?: string;
}

interface DbPushSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface DbUserNotificationInsert {
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  url: string | null;
}

interface AllowedMemberRow {
  email: string | null;
  auth_user_id: string | null;
  role: string;
  is_editor: boolean | null;
}

/** Destinataires possibles : uniquement les membres autorisés (ROADMAP SEC-06). */
interface AllowedRecipients {
  /** auth user ID de chaque membre autorisé */
  authIds: Set<string>;
  /** email de membre normalisé → auth user ID */
  byEmail: Map<string, string>;
  /** auth user IDs des admins et des owners éditeurs */
  validatorAuthIds: Set<string>;
}

interface RecipientResolution {
  userIds: string[];
  unresolvedMemberCount: number;
}

const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:notifications@lapetitemaison.guillaumebraillon.fr";

if (!supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.");
}

if (!vapidPublicKey || !vapidPrivateKey) {
  throw new Error("VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY sont requis.");
}

webPush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const formatDate = (value?: string): string => {
  if (!value) return "date inconnue";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "date inconnue";

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
};

const toErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error);
};

const logInfo = (event: string, meta?: Record<string, unknown>): void => {
  console.log(
    JSON.stringify({
      level: "info",
      event,
      ...(meta ?? {}),
    })
  );
};

const logError = (event: string, error: unknown, meta?: Record<string, unknown>): void => {
  console.error(
    JSON.stringify({
      level: "error",
      event,
      error: toErrorMessage(error),
      ...(meta ?? {}),
    })
  );
};

const extractBearerToken = (request: Request): string | null => {
  const authHeader = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!authHeader) return null;

  const [scheme, token] = authHeader.split(" ");
  if (!scheme || !token) return null;
  if (scheme.toLowerCase() !== "bearer") return null;

  const trimmedToken = token.trim();
  return trimmedToken.length > 0 ? trimmedToken : null;
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const NOTIFICATION_TYPES: readonly NotificationType[] = [
  "rental_created",
  "rental_confirmed",
  "rental_rejected",
  "rental_completed",
  "rental_deleted",
  "rental_paid",
  "request_pending",
  "app_updated",
  "suggestion_posted",
];

const MAX_TITLE_LENGTH = 150;
const MAX_BODY_LENGTH = 1000;
const MAX_URL_LENGTH = 500;

const isNotificationType = (value: unknown): value is NotificationType =>
  typeof value === "string" && (NOTIFICATION_TYPES as readonly string[]).includes(value);

/**
 * N'accepte qu'un chemin relatif de la même origine ("/…").
 * Tout le reste (schéma, "//hote", antislash, caractères de contrôle) est ignoré :
 * l'URL est ensuite stockée en base et ouverte par le service worker et l'app.
 */
const sanitizeNotificationUrl = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const url = value.trim();
  if (url.length === 0 || url.length > MAX_URL_LENGTH) return undefined;
  if (!url.startsWith("/") || url.startsWith("//") || url.includes("\\")) return undefined;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(url)) return undefined;
  return url;
};

const sanitizeText = (value: unknown, field: string, maxLength: number): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HttpError(400, `Champ ${field} invalide.`);
  }
  return value.trim().slice(0, maxLength);
};

const sanitizePayload = (payload: unknown): NotificationPayload => {
  if (!payload || typeof payload !== "object") {
    throw new HttpError(400, "payload invalide.");
  }
  const candidate = payload as Record<string, unknown>;
  if (!isNotificationType(candidate.type)) {
    throw new HttpError(400, "Type de notification inconnu.");
  }
  return {
    type: candidate.type,
    title: sanitizeText(candidate.title, "title", MAX_TITLE_LENGTH),
    body: sanitizeText(candidate.body, "body", MAX_BODY_LENGTH),
    url: sanitizeNotificationUrl(candidate.url),
  };
};

const buildPayload = (request: SendPushRequest): NotificationPayload => {
  if (request.payload) return sanitizePayload(request.payload);

  const type = request.type;
  if (!type) {
    throw new HttpError(400, "payload ou type est requis.");
  }

  const startDate = formatDate(request.startDate);
  const endDate = formatDate(request.endDate);

  switch (type) {
    case "rental_created":
      return {
        type,
        title: "Nouvelle demande de location",
        body: `Nouvelle demande de ${request.firstName ?? "membre"}, du ${startDate} au ${endDate}.`,
        url: sanitizeNotificationUrl(request.url),
      };
    case "rental_confirmed":
      return {
        type,
        title: "Séjour confirmé",
        body: `Votre séjour du ${startDate} au ${endDate} est confirmé.`,
        url: sanitizeNotificationUrl(request.url),
      };
    case "rental_rejected":
      return {
        type,
        title: "Demande refusée",
        body: "Votre demande de séjour a été refusée.",
        url: sanitizeNotificationUrl(request.url),
      };
    case "rental_completed":
      return {
        type,
        title: "Séjour terminé",
        body: "Votre séjour est terminé.",
        url: sanitizeNotificationUrl(request.url),
      };
    case "rental_deleted":
      return {
        type,
        title: "Location supprimée",
        body: "Une location a été supprimée.",
        url: sanitizeNotificationUrl(request.url),
      };
    case "request_pending":
      return {
        type,
        title: "Demande en attente",
        body: "Une demande de location est en attente de validation.",
        url: sanitizeNotificationUrl(request.url),
      };
    default:
      throw new HttpError(400, "Type de notification inconnu.");
  }
};

const listAuthUsersByEmail = async (): Promise<Map<string, string>> => {
  const usersByEmail = new Map<string, string>();
  let page = 1;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 1000,
    });

    if (error) throw error;

    data.users.forEach((user) => {
      const email = user.email?.trim().toLowerCase();
      if (email) usersByEmail.set(email, user.id);
    });

    if (data.users.length < 1000) break;
    page += 1;
  }

  return usersByEmail;
};

const MAX_MEMBER_EMAILS = 50;
const PENDING_ACCESS_COOLDOWN_HOURS = 24;
const RECIPIENT_TOPICS: readonly string[] = ["admins_and_owner_editors", "owner", "all"];

/**
 * Charge les membres autorisés et leur auth user ID.
 * `members.auth_user_id` est renseigné à chaque connexion ; pour un membre qui ne s'est pas
 * reconnecté depuis, on se rabat sur la recherche par email dans auth.users (une seule fois).
 */
const loadAllowedRecipients = async (): Promise<AllowedRecipients> => {
  const { data, error } = await supabase.from("members").select("email, auth_user_id, role, is_editor").eq("is_allowed", true);
  if (error) throw error;

  const rows = (data as AllowedMemberRow[] | null) ?? [];
  const authIds = new Set<string>();
  const byEmail = new Map<string, string>();
  const validatorAuthIds = new Set<string>();
  let usersByEmail: Map<string, string> | null = null;

  for (const row of rows) {
    const email = row.email?.trim().toLowerCase() || null;
    let authId = row.auth_user_id;
    if (!authId && email) {
      usersByEmail ??= await listAuthUsersByEmail();
      authId = usersByEmail.get(email) ?? null;
    }
    if (!authId) continue;

    authIds.add(authId);
    if (email) byEmail.set(email, authId);
    if (row.role === "admin" || (row.role === "owner" && row.is_editor === true)) {
      validatorAuthIds.add(authId);
    }
  }

  return { authIds, byEmail, validatorAuthIds };
};

const getRecipientUserIds = async (request: SendPushRequest, allowed: AllowedRecipients): Promise<RecipientResolution> => {
  const recipients = new Set<string>();
  let unresolvedMemberCount = 0;

  const addIfAllowed = (id: unknown): void => {
    if (typeof id === "string" && allowed.authIds.has(id)) recipients.add(id);
  };

  addIfAllowed(request.userId);
  request.userIds?.forEach(addIfAllowed);
  addIfAllowed(request.ownerUserId);
  if (request.type === "rental_created") addIfAllowed(request.editorUserId);

  if (request.topic === "admins_and_owner_editors") {
    allowed.validatorAuthIds.forEach((id) => recipients.add(id));
  }

  // "all" : tous les abonnés push… à condition d'être encore membres autorisés.
  if (request.topic === "all") {
    const { data, error } = await supabase.from("push_subscriptions").select("user_id");
    if (error) throw error;
    ((data ?? []) as { user_id: string }[]).forEach((row) => addIfAllowed(row.user_id));
  }

  request.memberEmails?.forEach((email) => {
    const authId = typeof email === "string" ? allowed.byEmail.get(email.trim().toLowerCase()) : undefined;
    if (authId) recipients.add(authId);
    else unresolvedMemberCount += 1;
  });

  return { userIds: Array.from(recipients), unresolvedMemberCount };
};

/**
 * Vérifie qu'un membre autorisé a le droit de cibler ces destinataires (ROADMAP SEC-06).
 * L'app ne cible que par `memberEmails` (et `topic` pour les demandes d'accès) :
 * le ciblage par auth user ID est réservé aux appels internes, l'envoi à tous aux admins.
 */
const assertRecipientRequestAllowed = (request: SendPushRequest, caller: CallerContext): void => {
  if (request.memberEmails !== undefined && (!Array.isArray(request.memberEmails) || request.memberEmails.length > MAX_MEMBER_EMAILS)) {
    throw new HttpError(400, "memberEmails invalide.");
  }
  if (request.userIds !== undefined && !Array.isArray(request.userIds)) {
    throw new HttpError(400, "userIds invalide.");
  }
  if (request.topic !== undefined && !RECIPIENT_TOPICS.includes(request.topic)) {
    throw new HttpError(400, "topic invalide.");
  }

  if (caller.isServiceRole) return;

  const targetsAuthIds =
    Boolean(request.userId) || Boolean(request.ownerUserId) || Boolean(request.editorUserId) || Boolean(request.userIds && request.userIds.length > 0);
  if (targetsAuthIds) {
    throw new HttpError(403, "Ciblage par identifiant réservé aux appels internes.");
  }
  if (request.topic === "all" && caller.role !== "admin") {
    throw new HttpError(403, "Envoi à tous réservé aux administrateurs.");
  }
};

/** Une même demande d'accès ne prévient les validateurs qu'une fois par période. */
const wasPendingAccessRecentlyNotified = async (body: string): Promise<boolean> => {
  const since = new Date(Date.now() - PENDING_ACCESS_COOLDOWN_HOURS * 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from("user_notifications")
    .select("id", { count: "exact", head: true })
    .eq("type", "request_pending")
    .eq("body", body)
    .gte("created_at", since);

  if (error) throw error;
  return (count ?? 0) > 0;
};

const removeExpiredSubscriptions = async (subscriptionIds: string[]): Promise<void> => {
  if (subscriptionIds.length === 0) return;

  const { error } = await supabase.from("push_subscriptions").delete().in("id", subscriptionIds);

  if (error) throw error;
};

const persistUserNotifications = async (userIds: string[], payload: NotificationPayload): Promise<void> => {
  if (userIds.length === 0) return;

  const rows: DbUserNotificationInsert[] = userIds.map((userId) => ({
    user_id: userId,
    type: payload.type,
    title: payload.title,
    body: payload.body,
    url: payload.url ?? null,
  }));

  const { error } = await supabase.from("user_notifications").insert(rows);
  if (error) throw error;
};

const getHttpStatusCode = (error: unknown): number | null => {
  if (typeof error !== "object" || error === null) return null;
  const maybeStatusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof maybeStatusCode === "number" ? maybeStatusCode : null;
};

interface CallerContext {
  userId: string;
  email: string;
  isAllowed: boolean;
  isServiceRole: boolean;
  /** Le compte a une fiche membre (même en attente) */
  hasMemberRow: boolean;
  role: string | null;
}

const getCallerContext = async (request: Request): Promise<CallerContext> => {
  const token = extractBearerToken(request);
  if (!token) throw new Error("Authorization Bearer token requis.");

  // Appel interne avec service role key → autorisé directement
  if (token === SUPABASE_SERVICE_ROLE_KEY) {
    return { userId: "service-role", email: "internal", isAllowed: true, isServiceRole: true, hasMemberRow: false, role: null };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(token);

  if (userError || !user) {
    throw new Error("Utilisateur non authentifié.");
  }

  const email = user.email?.trim().toLowerCase();
  if (!email) {
    throw new Error("Email utilisateur introuvable.");
  }

  const { data, error } = await supabase.from("members").select("is_allowed, role").eq("auth_user_id", user.id).maybeSingle();

  if (error) {
    throw error;
  }

  return {
    userId: user.id,
    email,
    isAllowed: data?.is_allowed === true,
    isServiceRole: false,
    hasMemberRow: Boolean(data),
    role: typeof data?.role === "string" ? data.role : null,
  };
};

const isPendingAccessRequest = (request: SendPushRequest, payload: NotificationPayload): boolean => {
  if (payload.type !== "request_pending") return false;
  if (request.topic !== "admins_and_owner_editors") return false;

  const hasDirectRecipients =
    Boolean(request.userId) ||
    Boolean(request.ownerUserId) ||
    Boolean(request.editorUserId) ||
    Boolean(request.userIds && request.userIds.length > 0) ||
    Boolean(request.memberEmails && request.memberEmails.length > 0);

  return !hasDirectRecipients;
};

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    // Authentification avant toute lecture du corps.
    const caller = await getCallerContext(request);
    const body = (await request.json().catch(() => {
      throw new HttpError(400, "Corps JSON invalide.");
    })) as SendPushRequest;
    if (!body || typeof body !== "object") {
      throw new HttpError(400, "Corps JSON invalide.");
    }
    const requestedPayload = buildPayload(body);
    // Un compte non autorisé peut seulement signaler sa propre demande d'accès,
    // s'il a déjà sa fiche membre (créée à la première connexion).
    const canSendPendingAccess = !caller.isAllowed && caller.hasMemberRow && isPendingAccessRequest(body, requestedPayload);

    if (!caller.isAllowed && !canSendPendingAccess) {
      throw new HttpError(403, "Utilisateur non autorisé à envoyer des notifications.");
    }
    if (caller.isAllowed) {
      assertRecipientRequestAllowed(body, caller);
    }

    const payload: NotificationPayload = caller.isAllowed
      ? requestedPayload
      : {
          type: "request_pending",
          title: "Nouvel utilisateur en attente",
          body: `${caller.email} a rejoint l'application et attend une autorisation.`,
        };

    const recipientRequest: SendPushRequest = caller.isAllowed ? body : { topic: "admins_and_owner_editors" };

    if (!caller.isAllowed && (await wasPendingAccessRecentlyNotified(payload.body))) {
      logInfo("send-push.pending_access_deduplicated", { callerUserId: caller.userId });
      return new Response(JSON.stringify({ message: "Demande déjà signalée.", sent: 0, removed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allowedRecipients = await loadAllowedRecipients();
    const recipientResolution = await getRecipientUserIds(recipientRequest, allowedRecipients);
    const recipientUserIds = recipientResolution.userIds;

    logInfo("send-push.received", {
      callerUserId: caller.userId,
      type: payload.type,
      topic: recipientRequest.topic ?? null,
      recipientCandidateCount: recipientUserIds.length,
      unresolvedMemberCount: recipientResolution.unresolvedMemberCount,
    });

    if (recipientUserIds.length === 0) {
      return new Response(
        JSON.stringify({
          message: "Aucun destinataire pour cette notification.",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    await persistUserNotifications(recipientUserIds, payload);

    const { data, error } = await supabase.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id", recipientUserIds);

    if (error) throw error;

    const subscriptions = (data as DbPushSubscription[] | null) ?? [];

    if (subscriptions.length === 0) {
      return new Response(
        JSON.stringify({
          message: "Aucune souscription push active.",
          sent: 0,
          removed: 0,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const expiredIds: string[] = [];
    let sentCount = 0;

    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await webPush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: {
                p256dh: subscription.p256dh,
                auth: subscription.auth,
              },
            },
            JSON.stringify(payload),
            { TTL: 60 }
          );
          sentCount += 1;
        } catch (error: unknown) {
          const statusCode = getHttpStatusCode(error);
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(subscription.id);
          } else {
            logError("send-push.delivery_failed", error, {
              subscriptionId: subscription.id,
              userId: subscription.user_id,
              payloadType: payload.type,
              statusCode,
            });
          }
        }
      })
    );

    await removeExpiredSubscriptions(expiredIds);

    logInfo("send-push.completed", {
      payloadType: payload.type,
      recipientCount: recipientUserIds.length,
      subscriptionCount: subscriptions.length,
      unresolvedMemberCount: recipientResolution.unresolvedMemberCount,
      sent: sentCount,
      removed: expiredIds.length,
    });

    return new Response(
      JSON.stringify({
        message: "Notifications traitées.",
        sent: sentCount,
        removed: expiredIds.length,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erreur serveur send-push.";

    logError("send-push.unhandled", error instanceof Error ? error : JSON.stringify(error));

    return new Response(JSON.stringify({ error: message }), {
      status:
        error instanceof HttpError
          ? error.status
          : message === "Authorization Bearer token requis." ||
              message === "Utilisateur non authentifié." ||
              message === "Email utilisateur introuvable." ||
              message === "Utilisateur non autorisé à envoyer des notifications."
            ? 403
            : 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
