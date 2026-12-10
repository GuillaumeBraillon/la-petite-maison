import { describe, expect, it } from "vitest";
import { planRentalNotifications, summarizePlan, UNKNOWN_MEMBER_NAME, type OutboxEvent, type PlanMember } from "./rentalNotificationPlan.ts";

const member = (overrides: Partial<PlanMember> & Pick<PlanMember, "id">): PlanMember => ({
  email: `${overrides.id}@example.com`,
  first_name: "Prénom",
  last_name: overrides.id,
  role: "owner",
  is_editor: false,
  is_allowed: true,
  auth_user_id: `auth-${overrides.id}`,
  ...overrides,
});

const MEMBERS = [member({ id: "admin", role: "admin" }), member({ id: "owner" }), member({ id: "other" }), member({ id: "sub", role: "sub_member" })];

const event = (overrides: Partial<OutboxEvent> = {}, rental: Partial<OutboxEvent["rental"]> = {}): OutboxEvent => ({
  event_type: "rental_created",
  previous_status: null,
  actor_auth_user_id: "auth-sub",
  ...overrides,
  rental: { id: "r1", owner_id: "owner", sub_member_id: "sub", status: "pending", is_paid: false, ...rental },
});

describe("planRentalNotifications", () => {
  it("prévient le propriétaire, le membre, les validateurs et les autres propriétaires, par push et email", () => {
    const plan = planRentalNotifications(event(), MEMBERS);
    expect(summarizePlan(plan)).toEqual([
      "push:owner:rental_created×1",
      "push:sub_member:rental_created×1",
      "push:validator:rental_created×1",
      "push:observer:rental_created×1",
      "email:owner:rental_created×1",
      "email:sub_member:rental_created×1",
      "email:validator:rental_created×1",
      "email:observer:rental_created×1",
    ]);
    expect(plan.deliveries[2].recipients).toEqual(["admin@example.com"]);
    expect(plan.deliveries[3].recipients).toEqual(["other@example.com"]);
  });

  it("résout les noms et l'auteur de l'action", () => {
    const plan = planRentalNotifications(event(), MEMBERS);
    expect(plan).toMatchObject({ ownerName: "Prénom owner", subMemberName: "Prénom sub", actorName: "Prénom sub", actorEmail: "sub@example.com" });
  });

  it("garde « membre inconnu » si le propriétaire a disparu, et aucun auteur sans session", () => {
    const plan = planRentalNotifications(event({ actor_auth_user_id: null }, { owner_id: "gone" }), MEMBERS);
    expect(plan.ownerName).toBe(UNKNOWN_MEMBER_NAME);
    expect(plan.actorName).toBeNull();
    expect(plan.deliveries.some((delivery) => delivery.audience === "owner")).toBe(false);
  });

  it("paiement : push seulement, aux propriétaires, sans les admins", () => {
    const plan = planRentalNotifications(event({ event_type: "rental_payment_changed" }, { status: "completed", is_paid: true }), MEMBERS);
    expect(summarizePlan(plan)).toEqual(["push:owner:rental_paid×1", "push:sub_member:rental_paid×1", "push:observer:rental_paid×1"]);
    expect(plan.deliveries[2].recipients).toEqual(["other@example.com"]);
  });

  it("type de notification selon le nouveau statut", () => {
    const types = (["pending", "confirmed", "rejected"] as const).map(
      (status) => planRentalNotifications(event({ event_type: "rental_status_changed", previous_status: "completed" }, { status }), MEMBERS).deliveries[0].type
    );
    expect(types).toEqual(["request_pending", "rental_confirmed", "rental_rejected"]);
  });

  it("rien si le statut n'a pas changé", () => {
    const plan = planRentalNotifications(event({ event_type: "rental_status_changed", previous_status: "pending" }), MEMBERS);
    expect(plan.deliveries).toEqual([]);
  });

  it("ignore les membres non autorisés dans la diffusion", () => {
    const members = [...MEMBERS, member({ id: "revoked", role: "admin", is_allowed: false })];
    const plan = planRentalNotifications(event(), members);
    expect(plan.deliveries.flatMap((delivery) => delivery.recipients)).not.toContain("revoked@example.com");
  });
});
