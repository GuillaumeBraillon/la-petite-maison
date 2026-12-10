import { describe, expect, it } from "vitest";
import { escapeHtml, newRentalTemplate, statusChangeTemplate, suggestionPostedTemplate, welcomeTemplate } from "./emailTemplates";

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

  it("rétablit dans le texte brut les caractères échappés de la phrase d'introduction", () => {
    const template = newRentalTemplate(params);
    expect(template.textContent).toContain("Une nouvelle demande de <b>Jean</b> (via Tom & Léa) vient d'être soumise");
    expect(template.textContent).not.toContain("&amp;");
    expect(template.textContent).not.toContain("&lt;");
  });

  it("échappe le prénom du message de bienvenue", () => {
    const template = welcomeTemplate({ firstName: "<script>x</script>", lastName: "Martin", email: "a@b.fr" });
    expect(template.htmlContent).not.toContain("<script>x</script>");
  });
});

describe("statusChangeTemplate — demande remise en attente (ROADMAP NOTIF-02)", () => {
  it("prévient un validateur, avec le nom du séjour concerné", () => {
    const email = statusChangeTemplate({
      ownerName: "Marie Dupont",
      subMemberName: "Jean",
      startDate: "01/01/2027",
      endDate: "04/01/2027",
      guests: 2,
      status: "pending",
      recipientRole: "validator",
    });
    expect(email.subject).toBe("Demande remise en attente — La Petite Maison");
    expect(email.htmlContent).toContain("Jean (via Marie Dupont)");
    expect(email.htmlContent).toContain("remis en attente");
  });
});

describe("suggestionPostedTemplate (ROADMAP NOTIF-03)", () => {
  it("annonce une nouvelle suggestion avec un lien vers la page", () => {
    const email = suggestionPostedTemplate({ authorName: "Marie", categoryLabel: "Équipement de la maison", excerpt: "Un barbecue ?", isReply: false });
    expect(email.subject).toBe("Nouvelle suggestion — La Petite Maison");
    expect(email.htmlContent).toContain("?view=suggestions");
    expect(email.textContent).toContain("Message : Un barbecue ?");
  });

  it("annonce une réponse et échappe le contenu saisi", () => {
    const email = suggestionPostedTemplate({ authorName: "<b>Jean</b>", categoryLabel: "Autre", excerpt: "<script>x</script>", isReply: true });
    expect(email.subject).toBe("Nouvelle réponse dans les suggestions — La Petite Maison");
    expect(email.htmlContent).not.toContain("<script>");
    expect(email.htmlContent).toContain("&lt;b&gt;Jean&lt;/b&gt;");
  });
});
