// ROADMAP NOTIF-01 : le plan calculé par le serveur (`supabase/functions/_shared/rentalNotificationPlan.ts`)
// doit prévenir exactement les mêmes personnes que l'envoi actuel depuis le navigateur
// (`rentalNotifications.ts` pour le push, `emailNotifications.ts` pour l'email).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRental } from "../test/factories";
import type { Rental, RentalStatus } from "../types";
import { planRentalNotifications, type OutboxEvent, type OutboxEventType, type PlanMember } from "../../supabase/functions/_shared/rentalNotificationPlan.ts";

type MemberRow = PlanMember & { label: string };

const MEMBERS: MemberRow[] = [
  {
    id: "admin",
    email: "Admin@Example.com",
    first_name: "Alice",
    last_name: "Admin",
    label: "",
    role: "admin",
    is_editor: false,
    is_allowed: true,
    auth_user_id: "u-admin",
  },
  {
    id: "owner-1",
    email: "o1@example.com",
    first_name: "Olivier",
    last_name: "Un",
    label: "",
    role: "owner",
    is_editor: true,
    is_allowed: true,
    auth_user_id: "u-o1",
  },
  {
    id: "owner-2",
    email: "o2@example.com",
    first_name: "Odile",
    last_name: "Deux",
    label: "",
    role: "owner",
    is_editor: false,
    is_allowed: true,
    auth_user_id: "u-o2",
  },
  {
    id: "owner-3",
    email: "o3@example.com",
    first_name: "Oscar",
    last_name: "Trois",
    label: "",
    role: "owner",
    is_editor: true,
    is_allowed: true,
    auth_user_id: "u-o3",
  },
  {
    id: "owner-off",
    email: "off@example.com",
    first_name: "Otto",
    last_name: "Off",
    label: "",
    role: "owner",
    is_editor: true,
    is_allowed: false,
    auth_user_id: null,
  },
  { id: "owner-nomail", email: null, first_name: "Sans", last_name: "Email", label: "", role: "owner", is_editor: false, is_allowed: true, auth_user_id: null },
  {
    id: "sub-1",
    email: "s1@example.com",
    first_name: "Sam",
    last_name: "Famille",
    label: "",
    role: "sub_member",
    is_editor: false,
    is_allowed: true,
    auth_user_id: "u-s1",
  },
  {
    id: "sub-off",
    email: "soff@example.com",
    first_name: "Sid",
    last_name: "Off",
    label: "",
    role: "sub_member",
    is_editor: false,
    is_allowed: false,
    auth_user_id: null,
  },
];

type Filter = (row: MemberRow) => boolean;

/** Requête `members` simulée : `in`, `eq`, `not(col, "is", null)` puis `await`. */
const membersQuery = (filters: Filter[] = []) => ({
  in: (column: keyof MemberRow, values: unknown[]) => membersQuery([...filters, (row) => values.includes(row[column])]),
  eq: (column: keyof MemberRow, value: unknown) => membersQuery([...filters, (row) => row[column] === value]),
  not: (column: keyof MemberRow, _operator: "is", value: null) => membersQuery([...filters, (row) => row[column] !== value]),
  then: (resolve: (result: { data: MemberRow[]; error: null }) => unknown) =>
    resolve({ data: MEMBERS.filter((row) => filters.every((filter) => filter(row))), error: null }),
});

vi.mock("./supabaseClient", () => ({
  supabase: {
    from: () => ({ select: () => membersQuery() }),
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
  },
}));

type Sent = { channel: "push" | "email"; type: string | null; recipients: string[] };
const sent: Sent[] = [];

vi.mock("./pushService", () => ({
  invokeSendPush: (body: { memberEmails: string[]; payload: { type: string } }) => {
    sent.push({ channel: "push", type: body.payload.type, recipients: [...body.memberEmails].sort() });
  },
}));

vi.mock("./emailService", () => ({
  invokeEmailSend: (params: { memberEmails: string[] }) => {
    sent.push({ channel: "email", type: null, recipients: [...params.memberEmails].sort() });
  },
}));

const { notifyNewRental, notifyStatusChange, notifyCompleted, notifyDeletedRental, notifyPaymentToggled } = await import("./rentalNotifications");
const { notifyEmailNewRental, notifyEmailStatusChange, notifyEmailCompleted, notifyEmailDeletedRental } = await import("./emailNotifications");

const toEvent = (eventType: OutboxEventType, rental: Rental, previousStatus: RentalStatus | null = null): OutboxEvent => ({
  event_type: eventType,
  previous_status: previousStatus,
  rental: { id: rental.id, owner_id: rental.ownerId, sub_member_id: rental.subMemberId ?? null, status: rental.status, is_paid: rental.isPaid },
  actor_auth_user_id: "u-s1",
});

const planned = (event: OutboxEvent): Sent[] =>
  planRentalNotifications(event, MEMBERS).deliveries.map((delivery) => ({
    channel: delivery.channel,
    type: delivery.channel === "push" ? delivery.type : null,
    recipients: [...delivery.recipients].sort(),
  }));

const sortSends = (sends: Sent[]): Sent[] => [...sends].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

/** Compare au navigateur ; un envoi vide rendrait la comparaison sans valeur. */
const expectSameAsApp = (event: OutboxEvent): void => {
  expect(sent.length).toBeGreaterThan(0);
  expect(sortSends(planned(event))).toEqual(sortSends(sent));
};

const RENTALS: [string, Partial<Rental>][] = [
  ["propriétaire validateur + membre Famille & Amis", { ownerId: "owner-1", subMemberId: "sub-1" }],
  ["propriétaire simple, sans membre", { ownerId: "owner-2" }],
  ["admin propriétaire de la location", { ownerId: "admin" }],
  ["membre Famille & Amis non autorisé", { ownerId: "owner-3", subMemberId: "sub-off" }],
  ["propriétaire sans email", { ownerId: "owner-nomail", subMemberId: "sub-1" }],
];

beforeEach(() => {
  sent.length = 0;
});

describe.each(RENTALS)("plan serveur = envoi du navigateur (%s)", (_label, overrides) => {
  it("nouvelle demande", async () => {
    const rental = makeRental({ ...overrides, status: "pending" });
    await notifyNewRental(rental);
    await notifyEmailNewRental(rental);
    expectSameAsApp(toEvent("rental_created", rental));
  });

  it.each<[RentalStatus, RentalStatus]>([
    ["pending", "confirmed"],
    ["confirmed", "rejected"],
    ["confirmed", "pending"],
    ["completed", "confirmed"],
  ])("changement de statut %s → %s", async (previousStatus, status) => {
    const rental = makeRental({ ...overrides, status });
    await notifyStatusChange(rental, previousStatus);
    await notifyEmailStatusChange(rental, previousStatus);
    expectSameAsApp(toEvent("rental_status_changed", rental, previousStatus));
  });

  it("clôture", async () => {
    const rental = makeRental({ ...overrides, status: "completed", totalPrice: 90 });
    await notifyCompleted(rental);
    await notifyEmailCompleted(rental);
    expectSameAsApp(toEvent("rental_completed", rental, "confirmed"));
  });

  it("suppression", async () => {
    const rental = makeRental({ ...overrides, status: "pending" });
    await notifyDeletedRental(rental);
    await notifyEmailDeletedRental(rental);
    expectSameAsApp(toEvent("rental_deleted", rental));
  });

  it.each([true, false])("paiement (payé : %s)", async (isPaid) => {
    const rental = makeRental({ ...overrides, status: "completed", isPaid });
    await notifyPaymentToggled(rental);
    expectSameAsApp(toEvent("rental_payment_changed", rental));
  });
});
