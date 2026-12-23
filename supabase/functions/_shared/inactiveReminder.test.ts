import { describe, expect, it } from "vitest";
import { buildReminderEmail, MAX_REMINDERS_PER_ABSENCE, shouldRemind, type ReminderMember } from "./inactiveReminder.ts";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse("2026-01-01T08:00:00.000Z");
const day = (count: number): string => new Date(START + count * DAY).toISOString();
const remindOn = (member: ReminderMember, dayNumber: number): boolean =>
  shouldRemind(member, { nowMs: START + dayNumber * DAY, inactiveDays: 30, cooldownDays: 7 });

const absent: ReminderMember = { created_at: day(-200), last_login: day(0), last_inactive_reminder_at: null };

describe("shouldRemind (AUDIT I6)", () => {
  it("relance trois fois pendant une absence d'un an, puis s'arrête", () => {
    const member = { ...absent };
    const sentOn: number[] = [];
    for (let current = 0; current <= 365; current += 1) {
      if (!remindOn(member, current)) continue;
      sentOn.push(current);
      member.last_inactive_reminder_at = day(current);
    }
    expect(sentOn).toEqual([30, 37, 44]);
    expect(sentOn).toHaveLength(MAX_REMINDERS_PER_ABSENCE);
  });

  it("n'insiste plus auprès d'un membre déjà relancé depuis longtemps", () => {
    expect(remindOn({ ...absent, last_inactive_reminder_at: day(190) }, 200)).toBe(false);
  });

  it("relance une fois un membre absent de longue date jamais relancé", () => {
    expect(remindOn(absent, 200)).toBe(true);
  });

  it("repart de zéro après une nouvelle connexion", () => {
    const back = { ...absent, last_login: day(100), last_inactive_reminder_at: day(44) };
    expect(remindOn(back, 120)).toBe(false);
    expect(remindOn(back, 130)).toBe(true);
  });

  it("part de la création de la fiche pour un membre jamais connecté", () => {
    expect(remindOn({ created_at: day(0), last_login: null, last_inactive_reminder_at: null }, 29)).toBe(false);
    expect(remindOn({ created_at: day(0), last_login: null, last_inactive_reminder_at: null }, 30)).toBe(true);
  });
});

describe("buildReminderEmail", () => {
  const params = { firstName: "Zoé <b>", inactiveDays: 30, loginUrl: "https://app.test" };

  it("échappe le prénom et indique comment couper les emails", () => {
    const email = buildReminderEmail(params);
    expect(email.htmlContent).toContain("Zoé &lt;b&gt;, nous avons besoin de vous");
    expect(email.htmlContent).not.toContain("<b>");
    expect(email.textContent).toContain("Pour ne plus recevoir d'emails");
  });

  it("ne propose un nouveau mot de passe qu'avec un lien", () => {
    expect(buildReminderEmail(params).textContent).not.toContain("mot de passe");
    const email = buildReminderEmail({ ...params, resetUrl: "https://auth.test/?a=1&b=2" });
    expect(email.textContent).toContain("Réinitialiser le mot de passe : https://auth.test/?a=1&b=2");
    expect(email.htmlContent).toContain('href="https://auth.test/?a=1&amp;b=2"');
  });
});
