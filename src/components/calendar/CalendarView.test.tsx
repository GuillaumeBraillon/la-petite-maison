// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeMember, makeRental } from "../../test/factories";
import type { CalendarEvent } from "../../types";
import { CalendarView } from "./CalendarView";

// Jours fériés et vacances : pas d'appel réseau dans les tests.
vi.mock("../../hooks/useCalendarEvents", () => ({
  useCalendarEvents: (): Map<string, CalendarEvent[]> =>
    new Map([
      ["2026-07-14", [{ type: "holiday", label: "Fête nationale" }]],
      ["2026-07-15", [{ type: "vacation", label: "Vacances d'été" }]],
    ]),
}));

const owner = makeMember({ id: "owner-1", role: "owner", firstName: "Olivier", lastName: "Proprio" });
const subMember = makeMember({ id: "sub-1", role: "sub_member", ownerId: "owner-1", firstName: "Sam", lastName: "Famille" });
// Du dimanche 5 au dimanche 12 juillet 2026 (7 nuits), pour Sam, membre d'Olivier.
const stay = makeRental({ id: "stay", ownerId: "owner-1", subMemberId: "sub-1", startDate: "2026-07-05T08:00:00.000Z", endDate: "2026-07-12T08:00:00.000Z" });

const renderCalendar = (props: Partial<Parameters<typeof CalendarView>[0]> = {}) => {
  const handlers = { onRentalClick: vi.fn(), onDayClick: vi.fn(), onCreateClick: vi.fn() };
  render(<CalendarView rentals={[stay]} members={[owner, subMember]} {...handlers} {...props} />);
  return handlers;
};

const monthTitle = () => screen.getByRole("heading", { level: 2 }).textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-07-20T10:00:00+02:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CalendarView", () => {
  it("s'ouvre sur le mois en cours et navigue d'un mois à l'autre, année comprise", () => {
    renderCalendar();
    expect(monthTitle()).toBe("juillet 2026");

    fireEvent.click(screen.getByRole("button", { name: "Mois précédent" }));
    expect(monthTitle()).toBe("juin 2026");

    for (let i = 0; i < 7; i += 1) fireEvent.click(screen.getByRole("button", { name: "Mois suivant" }));
    expect(monthTitle()).toBe("janvier 2027");

    fireEvent.click(screen.getByRole("button", { name: "Aujourd'hui" }));
    expect(monthTitle()).toBe("juillet 2026");
  });

  it("toucher un jour du mois propose une nouvelle location ce jour-là, à la souris ou au clavier", () => {
    const { onDayClick } = renderCalendar();
    const day = screen.getByRole("button", { name: "Nouvelle location le mercredi 22 juillet 2026" });

    fireEvent.click(day);
    fireEvent.keyDown(day, { key: "Enter" });

    expect(onDayClick).toHaveBeenCalledTimes(2);
    const clicked = onDayClick.mock.calls[0][0] as Date;
    expect([clicked.getFullYear(), clicked.getMonth(), clicked.getDate()]).toEqual([2026, 6, 22]);
  });

  it("les jours d'un autre mois de la grille ne sont pas cliquables", () => {
    renderCalendar();
    // La grille de juillet 2026 commence le lundi 29 juin.
    expect(screen.queryByRole("button", { name: /Nouvelle location le lundi 29 juin 2026/ })).toBeNull();
  });

  it("affiche la location chaque jour du séjour avec le nom du membre ; un clic ouvre la location, pas une création", () => {
    const { onRentalClick, onDayClick } = renderCalendar();
    // Le séjour occupe les cases du 5 au 12 juillet (grille de bureau, nom du membre seul).
    const badges = screen.getAllByTitle(/^Sam Famille — /);
    expect(badges).toHaveLength(8);

    fireEvent.click(badges[0]);
    expect(onRentalClick).toHaveBeenCalledWith(stay);
    expect(onDayClick).not.toHaveBeenCalled();
  });

  it("liste mobile : le nom du membre est suivi de celui du propriétaire", () => {
    renderCalendar();
    expect(screen.getAllByTitle(/^Sam Famille \(Olivier Proprio\) — /).length).toBeGreaterThan(0);
  });

  it("masque les jours fériés et les vacances à la demande", () => {
    renderCalendar();
    expect(screen.getAllByText("Fête nationale").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Vacances d'été").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Fériés" }));
    expect(screen.queryByText("Fête nationale")).toBeNull();
    expect(screen.getAllByText("Vacances d'été").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Vacances" }));
    expect(screen.queryByText("Vacances d'été")).toBeNull();
  });

  it("sans droit de création, ni bouton « Nouvelle location » ni bouton flottant", () => {
    render(<CalendarView rentals={[]} members={[]} />);
    expect(screen.queryByRole("button", { name: /Nouvelle location/ })).toBeNull();
  });
});
