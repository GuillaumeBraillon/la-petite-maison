// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PublicPageImage } from "../../types";
import { PublicPageImageGrid } from "./PublicPageImageGrid";

const image: PublicPageImage = {
  id: "img-1",
  storagePath: "a.jpg",
  publicUrl: "https://example.com/a.jpg",
  position: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const renderGrid = (onDelete = vi.fn(async () => undefined)) => {
  render(<PublicPageImageGrid images={[image]} editMode onDelete={onDelete} />);
  fireEvent.click(screen.getByRole("button", { name: "Supprimer la photo 1" }));
  return onDelete;
};
const inDialog = (name: string) => within(screen.getByRole("dialog")).getByRole("button", { name });

describe("PublicPageImageGrid : suppression d'une photo (AUDIT I11)", () => {
  it("demande confirmation avant de supprimer", async () => {
    const onDelete = renderGrid();
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(inDialog("Supprimer"));
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(image));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Annuler garde la photo", () => {
    const onDelete = renderGrid();
    fireEvent.click(inDialog("Annuler"));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("signale un échec", async () => {
    renderGrid(vi.fn().mockRejectedValue(new Error("refus")));
    fireEvent.click(inDialog("Supprimer"));
    expect((await screen.findByRole("alert")).textContent).toContain("n'a pas pu être supprimée");
  });
});
