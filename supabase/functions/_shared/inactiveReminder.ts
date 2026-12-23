/**
 * inactiveReminder.ts — Relance des membres inactifs : qui relancer, et avec quel email.
 * Code pur, utilisé par l'Edge Function `inactive-login-reminder` (AUDIT I6).
 */

import { escapeHtml } from "./emailTemplates.ts";

/** Relances envoyées au plus pendant une même absence. */
export const MAX_REMINDERS_PER_ABSENCE = 3;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export interface ReminderMember {
  created_at: string;
  last_login: string | null;
  last_inactive_reminder_at: string | null;
}

interface ReminderSettings {
  nowMs: number;
  inactiveDays: number;
  cooldownDays: number;
}

export interface ReminderEmail {
  subject: string;
  htmlContent: string;
  textContent: string;
}

const toMs = (value: string | null): number | null => {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
};

/**
 * Faut-il relancer ce membre ? L'absence commence à sa dernière connexion (à défaut, à la
 * création de sa fiche).
 * - Première relance après `inactiveDays` jours, puis une tous les `cooldownDays` jours.
 * - Arrêt après `MAX_REMINDERS_PER_ABSENCE` relances. Leur nombre se déduit de la durée de
 *   l'absence, sans compteur en base ; une nouvelle connexion remet tout à zéro.
 * - Un membre jamais relancé pendant cette absence l'est une fois, même si elle est ancienne.
 */
export const shouldRemind = (member: ReminderMember, { nowMs, inactiveDays, cooldownDays }: ReminderSettings): boolean => {
  const absentSinceMs = toMs(member.last_login) ?? toMs(member.created_at);
  if (absentSinceMs === null) return false;

  const absenceMs = nowMs - absentSinceMs;
  if (absenceMs < inactiveDays * DAY_IN_MS) return false;

  const lastReminderMs = toMs(member.last_inactive_reminder_at);
  if (lastReminderMs === null || lastReminderMs < absentSinceMs) return true;

  const isCooldownOver = nowMs - lastReminderMs >= cooldownDays * DAY_IN_MS;
  const isLimitReached = absenceMs >= (inactiveDays + MAX_REMINDERS_PER_ABSENCE * cooldownDays) * DAY_IN_MS;
  return isCooldownOver && !isLimitReached;
};

/** Email de relance. `resetUrl` : seulement pour un compte avec mot de passe. */
export const buildReminderEmail = (params: { firstName: string; inactiveDays: number; loginUrl: string; resetUrl?: string }): ReminderEmail => {
  const { firstName, inactiveDays, loginUrl, resetUrl } = params;
  const subject = "On ne vous voit plus sur La Petite Maison";
  const greeting = firstName.trim() || "Bonjour";
  const absence = `Vous ne vous êtes pas connecté depuis plus de ${inactiveDays} jours.`;
  const optOut = "Pour ne plus recevoir d'emails, désactivez-les depuis votre menu utilisateur, dans l'application.";
  const resetBlock = resetUrl
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">Si vous avez oublié votre mot de passe, vous pouvez en définir un nouveau :</p>
              <p style="margin:0 0 20px;">
                <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:10px 20px;background-color:#ffffff;border:1px solid #d1d5db;color:#2563eb;font-size:14px;font-weight:600;border-radius:8px;text-decoration:none;">Réinitialiser mon mot de passe</a>
              </p>`
    : "";

  const htmlContent = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
          <tr>
            <td style="background-color:#2563eb;padding:20px 28px;">
              <p style="margin:0;font-size:18px;font-weight:700;color:#ffffff;">La Petite Maison</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${escapeHtml(greeting)}, nous avons besoin de vous</h1>
              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">${absence}</p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">Revenez consulter vos demandes et vos locations en un clic :</p>
              <p style="margin:0 0 20px;">
                <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:10px 20px;background-color:#2563eb;color:#ffffff;font-size:14px;font-weight:600;border-radius:8px;text-decoration:none;">Se connecter à l'application</a>
              </p>
              ${resetBlock}
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280;">Si ce message ne vous concerne pas, vous pouvez simplement l'ignorer. ${optOut}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [`${greeting},`, "", absence, "", `Se connecter : ${loginUrl}`];
  if (resetUrl) textLines.push(`Réinitialiser le mot de passe : ${resetUrl}`);
  textLines.push("", "Si ce message ne vous concerne pas, ignorez-le.", optOut);

  return { subject, htmlContent, textContent: textLines.join("\n") };
};
