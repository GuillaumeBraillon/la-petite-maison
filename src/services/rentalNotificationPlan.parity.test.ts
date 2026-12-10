// ROADMAP NOTIF-01 : le plan calculé par le serveur (`supabase/functions/_shared/rentalNotificationPlan.ts`)
// doit prévenir exactement les mêmes personnes que l'envoi actuel depuis le navigateur
// (`rentalNotifications.ts` pour le push, `emailNotifications.ts` pour l'email), avec exactement
// les mêmes messages (`rentalNotificationContent.ts`) : titre et texte des push, sujet, HTML et
// texte des emails, liens d'agenda compris.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRental } from "../test/factories";
import type { Rental, RentalStatus } from "../types";
import { planRentalNotifications, type OutboxEvent, type OutboxEventType, type PlanMember } from "../../supabase/functions/_shared/rentalNotificationPlan.ts";
import { buildPlannedMessages } from "../../supabase/functions/_shared/rentalNotificationContent.ts";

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
    last_name: "Deux & <b>Co</b>",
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

/** Membre connecté qui fait l'action (null : aucune session). */
let actor: MemberRow | null = null;

vi.mock("./supabaseClient", () => ({
  supabase: {
    from: () => ({ select: () => membersQuery() }),
    auth: {
      getSession: async () => ({ data: { session: actor ? { user: { email: actor.email, user_metadata: {} } } : null }, error: null }),
    },
  },
}));

vi.mock("./api", () => ({
  fetchCurrentMember: async () => (actor ? { firstName: actor.first_name, lastName: actor.last_name, label: actor.label } : null),
}));

const SUPABASE_URL = "https://projet-test.supabase.co";
vi.stubEnv("VITE_SUPABASE_URL", SUPABASE_URL);

type Sent =
  | { channel: "push"; recipients: string[]; type: string; title: string; body: string }
  | { channel: "email"; recipients: string[]; subject: string; htmlContent: string; textContent: string };
const sent: Sent[] = [];

type PushBody = { memberEmails: string[]; payload: { type: string; title: string; body: string } };
type EmailBody = { memberEmails: string[]; subject: string; htmlContent: string; textContent: string };

vi.mock("./pushService", () => ({
  invokeSendPush: ({ memberEmails, payload }: PushBody) => {
    sent.push({ channel: "push", recipients: [...memberEmails].sort(), type: payload.type, title: payload.title, body: payload.body });
  },
}));

vi.mock("./emailService", () => ({
  invokeEmailSend: ({ memberEmails, subject, htmlContent, textContent }: EmailBody) => {
    sent.push({ channel: "email", recipients: [...memberEmails].sort(), subject, htmlContent, textContent });
  },
}));

const { notifyNewRental, notifyStatusChange, notifyCompleted, notifyDeletedRental, notifyPaymentToggled } = await import("./rentalNotifications");
const { notifyEmailNewRental, notifyEmailStatusChange, notifyEmailCompleted, notifyEmailDeletedRental } = await import("./emailNotifications");

/** La location telle que le trigger l'enregistre dans la file (`to_jsonb(new)`). */
const toEvent = (eventType: OutboxEventType, rental: Rental, previousStatus: RentalStatus | null = null): OutboxEvent => ({
  event_type: eventType,
  previous_status: previousStatus,
  rental: {
    id: rental.id,
    owner_id: rental.ownerId,
    sub_member_id: rental.subMemberId ?? null,
    status: rental.status,
    is_paid: rental.isPaid,
    start_date: rental.startDate,
    end_date: rental.endDate,
    actual_start_date: rental.actualStartDate ?? null,
    actual_end_date: rental.actualEndDate ?? null,
    guest_count: rental.guestCount,
    price: rental.price,
    electricity_cost: rental.electricityCost ?? null,
    total_price: rental.totalPrice ?? null,
    notes: rental.notes ?? null,
  },
  actor_auth_user_id: actor?.auth_user_id ?? null,
});

const planned = (event: OutboxEvent): Sent[] => {
  const plan = planRentalNotifications(event, MEMBERS);
  return buildPlannedMessages(event, plan, SUPABASE_URL).map(({ delivery, content }): Sent => {
    const recipients = [...delivery.recipients].sort();
    if (content?.channel === "push") return { channel: "push", recipients, ...content.push };
    if (content?.channel === "email") return { channel: "email", recipients, ...content.email };
    throw new Error(`Envoi prévu sans message : ${delivery.channel}:${delivery.audience}:${delivery.type}`);
  });
};

const sortSends = (sends: Sent[]): Sent[] => [...sends].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

/** Compare au navigateur ; un envoi vide rendrait la comparaison sans valeur. */
const expectSameAsApp = (event: OutboxEvent): void => {
  expect(sent.length).toBeGreaterThan(0);
  expect(sortSends(planned(event))).toEqual(sortSends(sent));
};

const RENTALS: [string, Partial<Rental>][] = [
  ["propriétaire validateur + membre Famille & Amis", { ownerId: "owner-1", subMemberId: "sub-1", notes: 'Clés chez "Jo", merci' }],
  ["propriétaire simple, sans membre", { ownerId: "owner-2" }],
  [
    "admin propriétaire, dates réelles et électricité",
    { ownerId: "admin", electricityCost: 12.2, actualStartDate: "2026-07-06T15:00:00.000Z", actualEndDate: "2026-07-12T22:30:00.000Z" },
  ],
  ["membre Famille & Amis non autorisé", { ownerId: "owner-3", subMemberId: "sub-off" }],
  ["propriétaire sans email, arrivée à 0 h 30 heure de Paris", { ownerId: "owner-nomail", subMemberId: "sub-1", startDate: "2026-07-04T22:30:00.000Z" }],
];

const ACTORS: [string, string | null][] = [
  ["sans session", null],
  ["action du membre Famille & Amis", "sub-1"],
  ["action de l'admin", "admin"],
  ["action d'un propriétaire", "owner-2"],
];

beforeEach(() => {
  sent.length = 0;
});

describe.each(ACTORS)("%s", (_actorLabel, actorId) => {
  beforeEach(() => {
    actor = MEMBERS.find((member) => member.id === actorId) ?? null;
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

    it.each([undefined, 95.5])("clôture (total saisi : %s)", async (totalPrice) => {
      const rental = makeRental({ ...overrides, status: "completed", totalPrice });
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
});
