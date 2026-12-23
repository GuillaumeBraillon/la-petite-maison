import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { mapPushSubscriptionToDb } from "./apiMappers";
import { logger } from "./logger";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;

/** Code Postgres d'une écriture refusée par les règles d'accès. */
const RLS_DENIED_CODE = "42501";
const RELEASE_TIMEOUT_MS = 3000;

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  bytes.forEach((value) => {
    binary += String.fromCharCode(value);
  });
  return btoa(binary);
};

const base64ToUint8Array = (base64: string): Uint8Array => {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(normalized);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
};

const isIosDevice = (): boolean => {
  const userAgent = window.navigator.userAgent;
  const iOSAgent = /iPad|iPhone|iPod/.test(userAgent);
  const touchMac = window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
  return iOSAgent || touchMac;
};

const isStandalonePwa = (): boolean => {
  const navigatorWithStandalone = window.navigator as Navigator & {
    standalone?: boolean;
  };

  return window.matchMedia("(display-mode: standalone)").matches || navigatorWithStandalone.standalone === true;
};

const isPushSupported = (): boolean => {
  if (typeof window === "undefined") return false;

  return "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;
};

const assertPushSupported = (): void => {
  if (!isPushSupported()) {
    throw new Error("Les notifications push ne sont pas supportées sur ce navigateur.");
  }

  if (isIosDevice() && !isStandalonePwa()) {
    throw new Error("Sur iOS, installez la PWA sur l'écran d'accueil pour activer les notifications.");
  }
};

const getCurrentSubscription = async (): Promise<PushSubscription | null> => {
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
};

const extractSubscriptionKeys = (subscription: PushSubscription): { p256dh: string; auth: string } => {
  const p256dhKey = subscription.getKey("p256dh");
  const authKey = subscription.getKey("auth");

  if (!p256dhKey || !authKey) {
    throw new Error("Impossible de lire les clés de souscription push.");
  }

  return {
    p256dh: bytesToBase64(new Uint8Array(p256dhKey)),
    auth: bytesToBase64(new Uint8Array(authKey)),
  };
};

export const requestPermission = async (): Promise<NotificationPermission> => {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }

  return Notification.requestPermission();
};

const createSubscription = (registration: ServiceWorkerRegistration): Promise<PushSubscription> =>
  registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
  });

const saveSubscription = async (userId: string, subscription: PushSubscription): Promise<PostgrestError | null> => {
  const { p256dh, auth } = extractSubscriptionKeys(subscription);
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(mapPushSubscriptionToDb({ userId, endpoint: subscription.endpoint, p256dh, auth }), { onConflict: "endpoint" });
  return error;
};

export const subscribeToPush = async (userId: string): Promise<void> => {
  assertPushSupported();

  if (!VAPID_PUBLIC_KEY) {
    throw new Error("VITE_VAPID_PUBLIC_KEY est manquante.");
  }

  const permission = await requestPermission();
  if (permission !== "granted") {
    throw new Error("La permission de notifications a été refusée.");
  }

  const registration = await navigator.serviceWorker.ready;
  const existingSubscription = await registration.pushManager.getSubscription();

  let error = await saveSubscription(userId, existingSubscription ?? (await createSubscription(registration)));

  // Appareil partagé (AUDIT I7) : l'abonnement du navigateur appartient encore au compte
  // précédent, la base refuse donc de le reprendre. On le remplace ; l'ancien cesse de fonctionner.
  if (existingSubscription && error?.code === RLS_DENIED_CODE) {
    await existingSubscription.unsubscribe();
    error = await saveSubscription(userId, await createSubscription(registration));
  }

  if (error) throw error;
};

/**
 * Avant la déconnexion : cet appareil ne doit plus recevoir les notifications du compte (AUDIT I7).
 * Ne touche pas aux autres appareils du membre. N'échoue jamais et n'attend pas plus de
 * `RELEASE_TIMEOUT_MS`, pour ne pas bloquer la déconnexion.
 */
export const releasePushOnThisDevice = async (): Promise<void> => {
  if (!isPushSupported()) return;

  const release = async (): Promise<void> => {
    // `getRegistration` et non `ready`, qui attend sans fin s'il n'y a pas de service worker.
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;

    // D'abord le navigateur : même hors ligne, l'abonnement n'est alors plus utilisable ici.
    await subscription.unsubscribe();
    const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
    if (error) throw error;
  };

  const timeout = new Promise<void>((resolve) => setTimeout(resolve, RELEASE_TIMEOUT_MS));
  await Promise.race([release().catch((err: unknown) => logger.error("Désabonnement push avant déconnexion :", err)), timeout]);
};

export const unsubscribeFromPush = async (userId: string): Promise<void> => {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  const subscription = await getCurrentSubscription();
  const endpoint = subscription?.endpoint;

  if (subscription) {
    await subscription.unsubscribe();
  }

  if (endpoint) {
    const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);

    if (error) throw error;
    return;
  }

  const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", userId);

  if (error) throw error;
};

export const isSubscribed = async (userId: string): Promise<boolean> => {
  if (!isPushSupported()) {
    return false;
  }

  const subscription = await getCurrentSubscription();
  if (!subscription) {
    return false;
  }

  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth,created_at")
    .eq("user_id", userId)
    .eq("endpoint", subscription.endpoint)
    .maybeSingle();

  if (error) throw error;
  return data !== null;
};

export const getPushSupportStatus = (): boolean => isPushSupported();
