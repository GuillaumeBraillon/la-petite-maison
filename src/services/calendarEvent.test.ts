import { describe, expect, it } from "vitest";
import { buildIcsContent, escapeIcsParam, escapeIcsText, isValidIcsEmail } from "./calendarEvent";

describe("escapeIcsText", () => {
  it("échappe les caractères spéciaux ICS", () => {
    expect(escapeIcsText("a,b;c\\d")).toBe("a\\,b\\;c\\\\d");
  });

  it("transforme tous les sauts de ligne en \\n littéral, sans retour chariot", () => {
    const escaped = escapeIcsText("ligne 1\r\nligne 2\rligne 3\nligne 4");
    expect(escaped).toBe("ligne 1\\nligne 2\\nligne 3\\nligne 4");
    expect(escaped).not.toMatch(/[\r\n]/);
  });

  it("retire les caractères de contrôle", () => {
    expect(escapeIcsText("a\u0000b\u001bc\u007f")).toBe("abc");
  });
});

describe("escapeIcsParam", () => {
  it("met la valeur entre guillemets et retire guillemets et sauts de ligne", () => {
    expect(escapeIcsParam('Jean "Jo"\r\nATTENDEE:x')).toBe('"Jean  Jo   ATTENDEE:x"');
  });
});

describe("isValidIcsEmail", () => {
  it("accepte une adresse normale", () => {
    expect(isValidIcsEmail("marie.dupont@example.fr")).toBe(true);
  });

  it("refuse une adresse qui contient un saut de ligne ou un séparateur", () => {
    expect(isValidIcsEmail("a@b.fr\r\nBEGIN:VEVENT")).toBe(false);
    expect(isValidIcsEmail("a@b.fr:x")).toBe(false);
    expect(isValidIcsEmail("pas-une-adresse")).toBe(false);
  });
});

describe("buildIcsContent", () => {
  it("ne laisse pas une note ajouter de ligne au fichier", () => {
    const ics = buildIcsContent({
      title: "Séjour",
      description: "Notes: arrivée tard\r\nATTENDEE:MAILTO:intrus@example.com",
      startDate: "2027-03-15T10:00:00.000Z",
      endDate: "2027-03-20T10:00:00.000Z",
      attendees: [{ email: "marie@example.fr", name: "Marie" }, { email: "x@y.fr\r\nURL:http://evil" }],
    });
    const lines = ics.split("\r\n");
    expect(lines.filter((line) => line.startsWith("ATTENDEE"))).toEqual([
      'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN="Marie":MAILTO:marie@example.fr',
    ]);
    expect(lines.some((line) => line.startsWith("URL:http://evil"))).toBe(false);
    expect(lines.find((line) => line.startsWith("DESCRIPTION:"))).toBe("DESCRIPTION:Notes: arrivée tard\\nATTENDEE:MAILTO:intrus@example.com");
  });
});
