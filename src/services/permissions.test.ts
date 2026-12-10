import { describe, expect, it } from "vitest";
import { makeMember, makeRental } from "../test/factories";
import { canCreateInlineSubMember, getPermissions, getRentalActionPermissions, isRentalInMemberScope } from "./permissions";

const admin = makeMember({ id: "admin-1", role: "admin" });
const validator = makeMember({ id: "owner-1", role: "owner", isEditor: true });
const owner = makeMember({ id: "owner-2", role: "owner", isEditor: false });
const subMember = makeMember({ id: "sub-1", role: "sub_member", ownerId: "owner-2" });

describe("getPermissions", () => {
  it("n'accorde rien sans membre connecté", () => {
    expect(Object.values(getPermissions(null)).some(Boolean)).toBe(false);
  });

  it("donne tous les droits à l'admin", () => {
    expect(Object.values(getPermissions(admin)).every(Boolean)).toBe(true);
  });

  it("réserve l'autorisation des comptes à l'admin", () => {
    expect(getPermissions(validator).authorizeUsers).toBe(false);
    expect(getPermissions(owner).authorizeUsers).toBe(false);
  });

  it("réserve le choix du rôle et du statut Validateur à l'admin (décision D6)", () => {
    expect(getPermissions(admin).changeMemberRoles).toBe(true);
    expect(getPermissions(validator).changeMemberRoles).toBe(false);
    expect(getPermissions(owner).changeMemberRoles).toBe(false);
    expect(getPermissions(subMember).changeMemberRoles).toBe(false);
  });

  it("donne au validateur la gestion des membres, des paiements et des finances", () => {
    expect(getPermissions(validator)).toMatchObject({ editMembers: true, togglePayment: true, manageFinances: true, createWithAnyStatus: true });
  });

  it("limite le propriétaire non validateur", () => {
    expect(getPermissions(owner)).toMatchObject({ editMembers: false, togglePayment: false, manageFinances: false, createWithAnyStatus: false });
    expect(getPermissions(owner).viewFinances).toBe(true);
  });

  it("limite le membre simple (pas de membres ni de finances)", () => {
    expect(getPermissions(subMember)).toMatchObject({ viewMembers: false, viewFinances: false, createLocations: true });
  });
});

describe("isRentalInMemberScope / getRentalActionPermissions", () => {
  const ownRental = makeRental({ ownerId: "owner-2", subMemberId: "sub-1" });
  const otherRental = makeRental({ ownerId: "owner-9", subMemberId: "sub-9" });

  it("ouvre toutes les locations à l'admin et au validateur", () => {
    expect(isRentalInMemberScope(admin, otherRental)).toBe(true);
    expect(isRentalInMemberScope(validator, otherRental)).toBe(true);
  });

  it("limite le propriétaire et le membre à leurs locations", () => {
    expect(isRentalInMemberScope(owner, ownRental)).toBe(true);
    expect(isRentalInMemberScope(owner, otherRental)).toBe(false);
    expect(isRentalInMemberScope(subMember, ownRental)).toBe(true);
    expect(isRentalInMemberScope(subMember, otherRental)).toBe(false);
  });

  it("réserve la suppression d'une location payée ou terminée aux validateurs (décision D3)", () => {
    const paid = makeRental({ ownerId: "owner-2", subMemberId: "sub-1", isPaid: true });
    const completed = makeRental({ ownerId: "owner-2", subMemberId: "sub-1", status: "completed" });
    for (const rental of [paid, completed]) {
      expect(getRentalActionPermissions(owner, rental).canDelete).toBe(false);
      expect(getRentalActionPermissions(subMember, rental).canDelete).toBe(false);
      expect(getRentalActionPermissions(validator, rental).canDelete).toBe(true);
      expect(getRentalActionPermissions(admin, rental).canDelete).toBe(true);
    }
  });

  it("laisse un membre annuler sa demande non payée", () => {
    expect(getRentalActionPermissions(subMember, ownRental).canDelete).toBe(true);
    expect(getRentalActionPermissions(owner, ownRental).canDelete).toBe(true);
  });

  it("réserve statut et paiement aux validateurs", () => {
    expect(getRentalActionPermissions(validator, otherRental)).toEqual({ canEdit: true, canDelete: true, canEditStatus: true, canTogglePayment: true });
    expect(getRentalActionPermissions(owner, ownRental)).toEqual({ canEdit: true, canDelete: true, canEditStatus: false, canTogglePayment: false });
    expect(getRentalActionPermissions(subMember, otherRental)).toEqual({ canEdit: false, canDelete: false, canEditStatus: false, canTogglePayment: false });
  });
});

describe("canCreateInlineSubMember", () => {
  it("est permis aux admins et propriétaires seulement", () => {
    expect(canCreateInlineSubMember(admin)).toBe(true);
    expect(canCreateInlineSubMember(owner)).toBe(true);
    expect(canCreateInlineSubMember(subMember)).toBe(false);
    expect(canCreateInlineSubMember(null)).toBe(false);
  });
});
