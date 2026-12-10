// Fabriques de données pour les tests : des objets valides par défaut,
// à surcharger uniquement sur les champs utiles au test.
import type { FinancialTransaction, Member, OwnerContributionSchedule, Rental } from "../types";

const TIMESTAMP = "2026-01-01T00:00:00.000Z";

export const makeMember = (overrides: Partial<Member> = {}): Member => ({
  id: "member-1",
  isAllowed: true,
  label: "Membre",
  firstName: "Marie",
  lastName: "Dupont",
  role: "sub_member",
  email: "marie@example.com",
  isEditor: false,
  emailNotificationsEnabled: true,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  ...overrides,
});

export const makeRental = (overrides: Partial<Rental> = {}): Rental => ({
  id: "rental-1",
  startDate: "2026-07-05T10:00:00.000Z",
  endDate: "2026-07-12T10:00:00.000Z",
  ownerId: "owner-1",
  guestCount: 2,
  price: 70,
  status: "confirmed",
  isPaid: false,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  ...overrides,
});

export const makeTransaction = (overrides: Partial<FinancialTransaction> = {}): FinancialTransaction => ({
  id: "tx-1",
  type: "income",
  amount: 100,
  transactionDate: "2026-03-15",
  categoryId: "category-1",
  description: "Transaction",
  source: "manual",
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  ...overrides,
});

export const makeSchedule = (overrides: Partial<OwnerContributionSchedule> = {}): OwnerContributionSchedule => ({
  id: "schedule-1",
  ownerId: "owner-1",
  amount: 50,
  frequency: "monthly",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  paymentDay: 5,
  isActive: true,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  ...overrides,
});
