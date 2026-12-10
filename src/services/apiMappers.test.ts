import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DbMember, DbUserNotification } from "./dbTypes";
import { mapMemberFromDb, mapMemberToDb, mapRentalToDb, mapUserNotificationFromDb } from "./apiMappers";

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
