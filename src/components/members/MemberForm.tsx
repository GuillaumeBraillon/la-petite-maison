import { useState } from "react";
import type { FormEvent } from "react";
import type { MemberRole, MemberFormValues } from "../../types";
import type { MemberFormProps } from "../../componentProps";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Button } from "../ui/Button";
import { MEMBER_ROLE_LABEL_MAP, MEMBER_ROLE_LIST } from "../../services/memberStatus";

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

const defaultValues: MemberFormValues = {
  isAllowed: false,
  label: "",
  firstName: "",
  lastName: "",
  role: "sub_member",
  isEditor: false,
  email: "",
  address: "",
  ownerId: undefined,
  emailNotificationsEnabled: true,
};

// ------------------------------------------------------------
// Component
// ------------------------------------------------------------

export const MemberForm = ({
  initialValues,
  members = [],
  canEdit = true,
  canToggleAuth = false,
  canChangeRole = false,
  onSubmit,
  onAuthorize,
  onToggleAuthorization,
  onCancel,
  submitLabel = "Enregistrer",
}: MemberFormProps) => {
  const [values, setValues] = useState<MemberFormValues>({
    ...defaultValues,
    ...initialValues,
  });
  const [loading, setLoading] = useState(false);
  // ROADMAP SEC-04 : l'email d'un membre autorisé est réservé aux admins (garde RLS identique).
  const isEmailLocked = !canToggleAuth && initialValues?.isAllowed === true;
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof MemberFormValues, string>>>({});

  const set = <K extends keyof MemberFormValues>(key: K, value: MemberFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  /** `isAllowed` : accès du membre une fois enregistré. */
  const validate = (isAllowed: boolean): boolean => {
    const next: typeof errors = {};
    if (!values.firstName.trim()) next.firstName = "Le prénom est requis.";
    if (!values.lastName.trim()) next.lastName = "Le nom est requis.";
    if (!values.label.trim()) next.label = "Le libellé est requis.";
    // Sans propriétaire parent, un membre « Famille & Amis » autorisé ne pourrait rien réserver (AUDIT M11).
    if (isAllowed && buildSubmitValues().role === "sub_member" && !values.ownerId) {
      next.ownerId = "Choisissez un propriétaire : sans lui, ce membre ne pourrait rien réserver.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  /** Valeurs à enregistrer, identiques quel que soit le bouton utilisé (AUDIT I2). */
  const buildSubmitValues = (): MemberFormValues => {
    const submitValues = { ...values, label: values.label.trim(), firstName: values.firstName.trim(), lastName: values.lastName.trim() };
    // Décision D6 : sans le droit de changer les rôles, on renvoie ceux d'origine
    // (« Famille & Amis » non validateur pour un nouveau membre), comme l'exige la base.
    if (!canChangeRole) {
      submitValues.role = initialValues?.role ?? defaultValues.role;
      submitValues.isEditor = initialValues?.isEditor ?? defaultValues.isEditor;
    }
    // Si le rôle n'est pas "owner", forcer isEditor à false
    if (submitValues.role !== "owner") {
      submitValues.isEditor = false;
    }
    return submitValues;
  };

  const handleToggleAllowed = async (checked: boolean) => {
    if (!onToggleAuthorization || !validate(checked)) return;
    // La case ne change pas avant l'enregistrement : en cas d'échec, elle reste fidèle à la base.
    setIsAuthorizing(true);
    try {
      await onToggleAuthorization(checked, { ...buildSubmitValues(), isAllowed: checked });
    } finally {
      setIsAuthorizing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate(values.isAllowed)) return;
    setLoading(true);
    try {
      await onSubmit(buildSubmitValues());
    } finally {
      setLoading(false);
    }
  };

  const handleAuthorize = async () => {
    if (!onAuthorize || !values.email || !validate(true)) return;
    setIsAuthorizing(true);
    try {
      await onAuthorize({ ...buildSubmitValues(), isAllowed: true });
    } finally {
      setIsAuthorizing(false);
    }
  };

  const needsOwner = values.role === "sub_member";
  const ownerCandidates = members.filter((m) => m.role === "owner");

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Input
        label="Libellé"
        placeholder="ex : Copine de Nicole"
        value={values.label}
        onChange={(e) => set("label", e.target.value)}
        error={errors.label}
        disabled={!canEdit}
        required
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Prénom"
          value={values.firstName}
          onChange={(e) => set("firstName", e.target.value)}
          error={errors.firstName}
          disabled={!canEdit}
          required
        />
        <Input label="Nom" value={values.lastName} onChange={(e) => set("lastName", e.target.value)} error={errors.lastName} disabled={!canEdit} required />
      </div>

      <Input
        label="Email"
        type="email"
        value={values.email}
        onChange={(e) => set("email", e.target.value)}
        error={errors.email}
        disabled={!canEdit || isEmailLocked}
        hint={isEmailLocked ? "Seul un administrateur peut modifier l'email d'un membre autorisé." : undefined}
        placeholder="Optionnel"
      />

      <Input
        label="Adresse postale"
        placeholder="Optionnel"
        value={values.address ?? ""}
        onChange={(e) => set("address", e.target.value || undefined)}
        disabled={!canEdit}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select
          label="Rôle"
          value={values.role}
          onChange={(e) => set("role", e.target.value as MemberRole)}
          disabled={!canEdit || !canChangeRole}
          hint={canEdit && !canChangeRole ? "Seul un administrateur peut changer le rôle." : undefined}
          required
        >
          {MEMBER_ROLE_LIST.map((role) => (
            <option key={role} value={role}>
              {MEMBER_ROLE_LABEL_MAP[role]}
            </option>
          ))}
        </Select>
      </div>

      {needsOwner && (
        <Select
          label="Propriétaire parent"
          value={values.ownerId ?? ""}
          onChange={(e) => set("ownerId", e.target.value || undefined)}
          placeholder="Sélectionner un propriétaire"
          error={errors.ownerId}
          hint="Obligatoire pour autoriser l'accès à l'application."
          disabled={!canEdit}
        >
          {ownerCandidates.map((m) => (
            <option key={m.id} value={m.id}>
              {m.firstName} {m.lastName}
            </option>
          ))}
        </Select>
      )}

      {values.role === "owner" && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={values.isEditor}
              onChange={(e) => set("isEditor", e.target.checked)}
              disabled={!canEdit || !canChangeRole}
              className="w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
            />
            <span className="text-sm font-medium text-gray-700">Peut valider les locations et les membres</span>
          </label>
          <p className="text-xs text-gray-500 mt-1 ml-7">
            {canChangeRole ? "Si décoché : accès en lecture seule" : "Seul un administrateur peut donner ou retirer le statut « Validateur »."}
          </p>
        </div>
      )}

      {canToggleAuth && initialValues?.isAllowed !== undefined && (
        <div className={`p-3 border rounded-lg ${values.isAllowed ? "bg-green-50 border-green-200" : "bg-orange-50 border-orange-200"}`}>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={values.isAllowed}
              onChange={(e) => handleToggleAllowed(e.target.checked)}
              className="w-4 h-4 cursor-pointer"
              disabled={!canToggleAuth || isAuthorizing || loading}
            />
            <span className="text-sm font-medium text-gray-700">Accès autorisé à l&apos;application</span>
          </label>
          <p className="text-xs text-gray-500 mt-1 ml-7">
            {values.isAllowed ? "Ce membre peut se connecter et utiliser l'application" : "Ce membre ne peut pas se connecter"}. Cocher ou décocher enregistre
            aussi vos autres modifications.
          </p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={loading || isAuthorizing} className="w-full sm:w-auto">
          Annuler
        </Button>
        <Button type="submit" loading={loading} disabled={isAuthorizing} className="w-full sm:w-auto">
          {submitLabel}
        </Button>
        {!values.isAllowed && canToggleAuth && onAuthorize && initialValues?.isAllowed === undefined && (
          <Button
            type="button"
            variant="primary"
            loading={isAuthorizing}
            disabled={loading || !values.email}
            onClick={handleAuthorize}
            className="w-full sm:w-auto"
          >
            ✓ Créer et autoriser
          </Button>
        )}
      </div>
    </form>
  );
};
