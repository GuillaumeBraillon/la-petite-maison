import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

export const FINANCIAL_TABS = [
  { id: "summary", label: "Synthèse" },
  { id: "movements", label: "Mouvements" },
  { id: "contributions", label: "Versements" },
  { id: "categories", label: "Catégories" },
] as const;

export type FinancialTabId = (typeof FINANCIAL_TABS)[number]["id"];

interface FinancialTabsProps {
  activeTab: FinancialTabId;
  onChange: (tab: FinancialTabId) => void;
  /** Contenu de l'onglet actif ; les autres panneaux restent vides. */
  renderPanel: (tab: FinancialTabId) => ReactNode;
}

/** Onglets de la page Finances, utilisables au clavier (flèches, Début, Fin). */
export const FinancialTabs = ({ activeTab, onChange, renderPanel }: FinancialTabsProps) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number): void => {
    let nextIndex = currentIndex;

    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % FINANCIAL_TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + FINANCIAL_TABS.length) % FINANCIAL_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = FINANCIAL_TABS.length - 1;
    else return;

    event.preventDefault();
    onChange(FINANCIAL_TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="min-w-0">
      <div role="tablist" aria-label="Rubriques financières" className="flex min-w-0 items-end gap-0.5 border-b border-gray-300 bg-gray-100">
        {FINANCIAL_TABS.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={`financial-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`financial-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            className={[
              "relative flex min-h-11 min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-t-lg border px-1 py-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600 sm:px-3 sm:text-sm",
              activeTab === tab.id
                ? "-mb-px z-10 border-gray-300 border-b-white bg-white text-gray-900"
                : "border-gray-300 bg-gray-200 text-gray-700 hover:bg-gray-300",
            ].join(" ")}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {FINANCIAL_TABS.map((tab) => (
        <section
          key={tab.id}
          id={`financial-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`financial-tab-${tab.id}`}
          tabIndex={0}
          hidden={activeTab !== tab.id}
          className="min-w-0 border-x border-b border-gray-300 bg-white p-4 focus:outline-none sm:p-6"
        >
          <div className="flex flex-col gap-6">{activeTab === tab.id && renderPanel(tab.id)}</div>
        </section>
      ))}
    </div>
  );
};
