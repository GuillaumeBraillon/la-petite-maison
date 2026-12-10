import { useEffect, useMemo, useState } from "react";
import type { FinancialCategory, FinancialTransactionType, Member } from "../../types";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import type { FinancialTransactionFormValues } from "./FinancialTransactionModal";

export interface FinancialTransactionCreateRowConfig {
  categories: FinancialCategory[];
  owners: Member[];
  defaultDate: string;
  defaultType?: FinancialTransactionType;
  saving: boolean;
  onTypeChange: (type: FinancialTransactionType) => void;
  onSubmit: (values: FinancialTransactionFormValues) => Promise<boolean>;
}

interface FinancialTransactionCreateRowProps {
  config: FinancialTransactionCreateRowConfig;
  /** Nombre de colonnes du tableau, pour la ligne d'erreur. */
  columnCount: number;
}

const FORM_ID = "financial-transaction-create-form";

/** Ligne de saisie rapide en tête du tableau des mouvements (écrans larges). */
export const FinancialTransactionCreateRow = ({ config, columnCount }: FinancialTransactionCreateRowProps) => {
  const [type, setType] = useState<FinancialTransactionType>("expense");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(config.defaultDate);
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const categories = useMemo(() => config.categories.filter((category) => category.type === type), [config.categories, type]);

  useEffect(() => {
    if (config.defaultType && config.defaultType !== type) setType(config.defaultType);
  }, [config.defaultType, type]);

  useEffect(() => {
    if (categories.some((category) => category.id === categoryId)) return;
    setCategoryId(categories[0]?.id ?? "");
  }, [categories, categoryId]);

  const reset = (): void => {
    setType("expense");
    setAmount("");
    setDate(config.defaultDate);
    setCategoryId("");
    setDescription("");
    setOwnerId("");
    setError(null);
  };

  const handleSubmit = async (): Promise<void> => {
    const parsedAmount = Number(amount);

    if (!/^\d+(?:\.\d{1,2})?$/.test(amount.trim()) || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Saisissez un montant supérieur à 0 avec au maximum deux décimales.");
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError("Choisissez une date valide.");
      return;
    }
    if (!categoryId) {
      setError("Choisissez une catégorie.");
      return;
    }

    setError(null);
    const created = await config.onSubmit({
      type,
      amount: parsedAmount,
      transactionDate: date,
      categoryId,
      description: description.trim(),
      ownerId: ownerId || undefined,
    });
    if (created) {
      setAmount("");
      setDescription("");
      setOwnerId("");
    }
  };

  return (
    <>
      <tr className="align-top border-b-2 border-primary-300 bg-primary-50">
        <td className="px-3 py-3">
          {/* Le formulaire tient dans une cellule ; les champs des autres cellules s'y rattachent par `form`. */}
          <form
            id={FORM_ID}
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          />
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-primary-700">Nouvelle saisie</p>
          <Input
            form={FORM_ID}
            aria-label="Date du nouveau mouvement"
            type="date"
            value={date}
            disabled={config.saving}
            onChange={(event) => {
              setDate(event.target.value);
              setError(null);
            }}
            required
            className="min-w-[9rem] text-xs"
          />
        </td>
        <td className="space-y-2 px-3 py-3">
          <Select
            form={FORM_ID}
            aria-label="Type du nouveau mouvement"
            value={type}
            disabled={config.saving}
            onChange={(event) => {
              const nextType = event.target.value as FinancialTransactionType;
              setType(nextType);
              config.onTypeChange(nextType);
              setError(null);
            }}
            className="min-w-[8rem] text-xs"
          >
            <option value="expense">Dépense</option>
            <option value="income">Revenu</option>
          </Select>
          <Select
            form={FORM_ID}
            aria-label="Catégorie du nouveau mouvement"
            value={categoryId}
            disabled={config.saving}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setError(null);
            }}
            placeholder={categories.length > 0 ? "Catégorie" : "Aucune catégorie active"}
            required
            className="min-w-[8rem] text-xs"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </td>
        <td className="space-y-2 px-3 py-3">
          <Input
            form={FORM_ID}
            aria-label="Description du nouveau mouvement (facultative)"
            value={description}
            disabled={config.saving}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Description (facultative)"
            className="min-w-[12rem] text-xs"
          />
          <Select
            form={FORM_ID}
            aria-label="Propriétaire concerné (facultatif)"
            value={ownerId}
            disabled={config.saving}
            onChange={(event) => setOwnerId(event.target.value)}
            className="min-w-[12rem] text-xs"
          >
            <option value="">Aucun propriétaire associé</option>
            {config.owners.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.label || `${owner.firstName} ${owner.lastName}`}
              </option>
            ))}
          </Select>
        </td>
        <td className="px-3 py-3">
          <Input
            form={FORM_ID}
            aria-label="Montant du nouveau mouvement"
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
            value={amount}
            disabled={config.saving}
            onChange={(event) => {
              setAmount(event.target.value);
              setError(null);
            }}
            placeholder="0,00"
            required
            className="min-w-[7rem] text-right text-xs"
          />
        </td>
        <td className="px-3 py-3 text-right">
          <div className="flex flex-col items-end gap-2">
            <Button type="submit" form={FORM_ID} size="xs" loading={config.saving}>
              Enregistrer
            </Button>
            <Button type="button" variant="ghost" size="xs" onClick={reset} disabled={config.saving}>
              Annuler
            </Button>
          </div>
        </td>
      </tr>
      {error && (
        <tr>
          <td colSpan={columnCount} className="px-3 py-2 text-sm text-red-700">
            <p role="alert">{error}</p>
          </td>
        </tr>
      )}
    </>
  );
};
