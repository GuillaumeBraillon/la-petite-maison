import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DbMember, DbUserNotification } from "./dbTypes";
import {
  mapFinancialCategoryToDb,
  mapMemberAccessFromDb,
  mapMemberAuthLinkToDb,
  mapMemberContactFromDb,
  mapMemberFromDb,
  mapMemberToDb,
  mapPendingMemberToDb,
  mapPublicPageImageFromDb,
  mapPublicPageImageToDb,
  mapPublicPageToDb,
  mapPushSubscriptionToDb,
  mapRentalToDb,
  mapUserNotificationFromDb,
} from "./apiMappers";

const dbMember: DbMember = {
  id: "member-1",
  auth_user_id: null,
  is_allowed: true,
  label: "Marie",
  first_name: "Marie",
  last_name: "Dupont",
  role: "owner",
  email: null,
  auth_provider: null,
  avatar_url: null,
  address: null,
  last_login: null,
  last_inactive_reminder_at: null,
  owner_id: null,
  is_editor: true,
  email_notifications_enabled: true,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("mapMemberFromDb / mapMemberToDb", () => {
  it("convertit les null en undefined", () => {
    const member = mapMemberFromDb(dbMember);
    expect(member.email).toBeUndefined();
    expect(member.ownerId).toBeUndefined();
    expect(member.isEditor).toBe(true);
  });

  it("force is_editor à false pour un rôle autre que propriétaire", () => {
    expect(mapMemberToDb({ role: "sub_member", isEditor: true }).is_editor).toBe(false);
    expect(mapMemberToDb({ role: "owner", isEditor: true }).is_editor).toBe(true);
  });

  it("envoie null pour un email vide en création", () => {
    expect(mapMemberToDb({ email: "" }).email).toBeNull();
    expect(mapMemberToDb({ email: undefined }).email).toBeNull();
  });

  it("enregistre l'email en minuscules, sans espaces autour (AUDIT I9)", () => {
    expect(mapMemberToDb({ email: " Nicole.Dupont@Example.COM " }).email).toBe("nicole.dupont@example.com");
  });

  it("n'inclut pas les champs absents d'une mise à jour partielle", () => {
    expect(mapMemberToDb({ firstName: "Jeanne" })).toEqual({ first_name: "Jeanne" });
  });
});

describe("mapRentalToDb", () => {
  it("envoie null pour vider le total final ou l'électricité", () => {
    expect(mapRentalToDb({ totalPrice: undefined, electricityCost: undefined })).toEqual({ total_price: null, electricity_cost: null });
    expect(mapRentalToDb({ electricityCost: 12.345 })).toEqual({ electricity_cost: 12.35 });
    expect(mapRentalToDb({ electricityCost: 0.1 + 0.2 })).toEqual({ electricity_cost: 0.3 });
  });

  it("garde un tarif à 0 €", () => {
    expect(mapRentalToDb({ price: 0 })).toEqual({ price: 0 });
  });

  it("envoie null pour vider le membre rattaché ou les notes (ROADMAP DATA-04)", () => {
    expect(mapRentalToDb({ subMemberId: undefined, notes: undefined })).toEqual({ sub_member_id: null, notes: null });
  });

  it("transmet un nouveau membre rattaché et de nouvelles notes", () => {
    expect(mapRentalToDb({ subMemberId: "sub-1", notes: "Clés chez la voisine" })).toEqual({ sub_member_id: "sub-1", notes: "Clés chez la voisine" });
  });

  it("ne touche pas au membre rattaché ni aux notes s'ils sont absents de la mise à jour", () => {
    expect(mapRentalToDb({ isPaid: true })).toEqual({ is_paid: true });
  });
});

describe("mapUserNotificationFromDb (ROADMAP SEC-02)", () => {
  const dbNotification: DbUserNotification = {
    id: "n-1",
    user_id: "u-1",
    type: "rental_created",
    title: "Titre",
    body: "Texte",
    url: null,
    is_read: false,
    created_at: "2026-01-01T00:00:00.000Z",
  };

  beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "https://maison.example" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("garde un lien interne", () => {
    expect(mapUserNotificationFromDb({ ...dbNotification, url: "/?view=rentals" }).url).toBe("/?view=rentals");
  });

  it("supprime un lien dangereux", () => {
    expect(mapUserNotificationFromDb({ ...dbNotification, url: "javascript:alert(1)" }).url).toBeUndefined();
  });
});

describe("mappers de liaison compte ↔ membre (ROADMAP FE-08)", () => {
  it("n'écrit que les champs fournis", () => {
    expect(mapMemberAuthLinkToDb({ authUserId: "auth-1", lastLogin: "2026-12-10T10:00:00.000Z" })).toEqual({
      auth_user_id: "auth-1",
      last_login: "2026-12-10T10:00:00.000Z",
    });
    expect(mapMemberAuthLinkToDb({})).toEqual({});
  });

  it("crée une demande d'accès toujours non autorisée", () => {
    expect(mapPendingMemberToDb({ authUserId: "auth-1", email: "marie@example.com", label: "Marie D", firstName: "Marie", lastName: "D" })).toEqual({
      auth_user_id: "auth-1",
      email: "marie@example.com",
      is_allowed: false,
      label: "Marie D",
      first_name: "Marie",
      last_name: "D",
    });
  });

  it("lit la fiche d'accès sans valeurs null", () => {
    expect(mapMemberAccessFromDb({ ...dbMember, auth_user_id: null, auth_provider: "google" })).toEqual({
      id: "member-1",
      email: undefined,
      role: "owner",
      isAllowed: true,
      authProvider: "google",
      avatarUrl: undefined,
      authUserId: undefined,
    });
  });

  it("lit les coordonnées d'un membre", () => {
    expect(mapMemberContactFromDb({ ...dbMember, email: "marie@example.com" })).toEqual({
      id: "member-1",
      email: "marie@example.com",
      firstName: "Marie",
      lastName: "Dupont",
      label: "Marie",
      role: "owner",
      isEditor: true,
    });
  });
});

describe("autres mappers d'écriture (ROADMAP FE-08)", () => {
  it("catégorie financière", () => {
    expect(mapFinancialCategoryToDb({ type: "expense", name: "Jardin" })).toEqual({ transaction_type: "expense", name: "Jardin", created_by_member_id: null });
  });

  it("abonnement push", () => {
    expect(mapPushSubscriptionToDb({ userId: "u1", endpoint: "https://push.example/1", p256dh: "k", auth: "a" })).toEqual({
      user_id: "u1",
      endpoint: "https://push.example/1",
      p256dh: "k",
      auth: "a",
    });
  });

  it("page publique : un champ vidé devient null, un champ absent n'est pas envoyé", () => {
    expect(mapPublicPageToDb({ title: "Bienvenue", practicalInfo: undefined })).toEqual({ title: "Bienvenue", practical_info: null });
  });

  it("image de la page publique", () => {
    expect(mapPublicPageImageToDb({ storagePath: "a.jpg", position: 2 })).toEqual({ storage_path: "a.jpg", caption: null, position: 2 });
    const image = mapPublicPageImageFromDb(
      { id: "img-1", storage_path: "a.jpg", caption: null, position: 2, created_at: "2026-12-10T10:00:00.000Z" },
      (storagePath) => `https://cdn.example/${storagePath}`
    );
    expect(image.publicUrl).toBe("https://cdn.example/a.jpg");
  });
});
