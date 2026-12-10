import { describe, expect, it } from "vitest";
import { escapeHtml, newRentalTemplate, welcomeTemplate } from "./emailTemplates";

describe("escapeHtml (ROADMAP SEC-09)", () => {
  it("neutralise les caractères HTML", () => {
    expect(escapeHtml(`<img src=x onerror="alert(1)"> & 'Léa'`)).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;Léa&#39;");
  });
});

describe("templates email (ROADMAP SEC-09)", () => {
  const params = {
    ownerName: "Tom & Léa",
    subMemberName: "<b>Jean</b>",
    startDate: "05/07/2026",
    endDate: "12/07/2026",
    guests: 2,
    recipientRole: "validator" as const,
  };

  it("échappe les noms dans le HTML, sans toucher au texte brut", () => {
    const template = newRentalTemplate(params);
    expect(template.htmlContent).not.toContain("<b>Jean</b>");
    expect(template.htmlContent).toContain("&lt;b&gt;Jean&lt;/b&gt;");
    expect(template.htmlContent).toContain("Tom &amp; Léa");
    expect(template.textContent).toContain("<b>Jean</b> (via Tom & Léa)");
  });

  it("échappe le prénom du message de bienvenue", () => {
    const template = welcomeTemplate({ firstName: "<script>x</script>", lastName: "Martin", email: "a@b.fr" });
    expect(template.htmlContent).not.toContain("<script>x</script>");
  });
});
