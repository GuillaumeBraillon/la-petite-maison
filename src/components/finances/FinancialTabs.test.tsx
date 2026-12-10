// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { FinancialTabs, type FinancialTabId } from "./FinancialTabs";

const Harness = () => {
  const [tab, setTab] = useState<FinancialTabId>("summary");
  return <FinancialTabs activeTab={tab} onChange={setTab} renderPanel={(id) => <p>Contenu {id}</p>} />;
};

describe("FinancialTabs (ROADMAP OPS-01)", () => {
  it("affiche seulement le panneau de l'onglet actif", async () => {
    render(<Harness />);
    expect(screen.getByText("Contenu summary")).toBeTruthy();
    expect(screen.queryByText("Contenu movements")).toBeNull();

    await userEvent.click(screen.getByRole("tab", { name: "Mouvements" }));
    expect(screen.getByText("Contenu movements")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Mouvements" }).getAttribute("aria-selected")).toBe("true");
  });

  it("se parcourt au clavier (flèches, Début, Fin)", async () => {
    render(<Harness />);
    const summary = screen.getByRole("tab", { name: "Synthèse" });
    summary.focus();

    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Mouvements" }));
    expect(screen.getByText("Contenu movements")).toBeTruthy();

    await userEvent.keyboard("{End}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Catégories" }));

    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(summary);

    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Catégories" }).getAttribute("tabindex")).toBe("0");
  });
});
