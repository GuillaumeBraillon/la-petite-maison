import { useState } from "react";
import { UserPlus } from "lucide-react";
import type { Member, MemberFormValues } from "../types";
import { useAppDataContext } from "../contexts/AppDataContext";
import { getPermissions } from "../services/permissions";
import { MemberList } from "../components/members/MemberList";
import { FilterBar } from "../components/ui/FilterBar";
import { MemberForm } from "../components/members/MemberForm";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { useError } from "../contexts/ErrorContext";
import { useToast } from "../contexts/ToastContext";
import { createMember, updateMember, deleteMember } from "../services/apiCrud";
import { TOAST_MESSAGES } from "../services/messageCatalog";
import { notifyEmailMemberAuthorized } from "../services/emailNotifications";
import { supabase } from "../services/supabaseClient";

// ------------------------------------------------------------
// Page
// ------------------------------------------------------------

export const MembersPage = () => {
  const { members, currentMember, refresh: onRefresh } = useAppDataContext();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [sendingPasswordResetForId, setSendingPasswordResetForId] = useState<string | null>(null);
  const { setError, clearError } = useError();
  const { showToast } = useToast();
  const permissions = getPermissions(currentMember ?? null);
  const canSendPasswordReset = currentMember?.role === "admin" || (currentMember?.role === "owner" && currentMember.isEditor);

  // Filters
  type RoleOption = "all" | "admin" | "owner" | "sub_member";
  type BoolFilter = "all" | "yes" | "no";
  const [roleFilter, setRoleFilter] = useState<RoleOption>("all");
  const [isAllowedFilter, setIsAllowedFilter] = useState<BoolFilter>("all");
  const [isEditorFilter, setIsEditorFilter] = useState<BoolFilter>("all");

  // Les administrateurs ne doivent être visibles que par d'autres administrateurs
  const visibleMembers = members.filter((m) => {
    if (m.role === "admin") {
      return currentMember?.role === "admin";
    }
    return true;
  });

  // Apply UI filters (role + boolean fields)
  const filteredMembers = visibleMembers.filter((m) => {
    if (roleFilter !== "all" && m.role !== roleFilter) return false;
    if (isAllowedFilter !== "all") {
      if (isAllowedFilter === "yes" && !m.isAllowed) return false;
      if (isAllowedFilter === "no" && m.isAllowed) return false;
    }
    if (isEditorFilter !== "all") {
      if (isEditorFilter === "yes" && !m.isEditor) return false;
      if (isEditorFilter === "no" && m.isEditor) return false;
    }
    return true;
  });

  const openCreate = () => {
    setEditing(null);
    clearError();
    setModalOpen(true);
  };
  const openEdit = (m: Member) => {
    setEditing(m);
    clearError();
    setModalOpen(true);
  };
  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
  };

  const handleSubmit = async (values: Omit<Member, "id" | "createdAt" | "updatedAt">) => {
    try {
      if (editing) {
        await updateMember(editing.id, values);
        showToast({
          variant: "success",
          ...TOAST_MESSAGES.member.updated,
        });
      } else {
        await createMember(values);
        showToast({
          variant: "success",
          ...TOAST_MESSAGES.member.created,
        });
      }
      await onRefresh();
      closeModal();
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: editing ? "Modification du membre" : "Création du membre",
      });
    }
  };

  const handleDelete = (m: Member) => {
    setMemberToDelete(m);
  };

  const closeDeleteModal = () => {
    setMemberToDelete(null);
  };

  const confirmDelete = async () => {
    if (!memberToDelete || deletingMember) return;

    try {
      setDeletingMember(true);
      await deleteMember(memberToDelete.id);
      await onRefresh();
      setMemberToDelete(null);
      const deletedToast = TOAST_MESSAGES.member.deleted(`${memberToDelete.firstName} ${memberToDelete.lastName}`);
      showToast({
        variant: "success",
        ...deletedToast,
      });
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Suppression du membre",
      });
    } finally {
      setDeletingMember(false);
    }
  };

  /** Email de bienvenue, avec le propriétaire qui vient d'être enregistré sur la fiche. */
  const sendWelcomeEmail = (member: Member) => {
    if (!member.email) return;
    const owner = member.role === "sub_member" ? members.find((candidate) => candidate.id === member.ownerId) : undefined;
    void notifyEmailMemberAuthorized({
      email: member.email,
      firstName: member.firstName,
      lastName: member.lastName,
      ownerName: owner ? `${owner.firstName} ${owner.lastName}`.trim() : undefined,
    });
  };

  const handleAuthorizeFromForm = async (values: MemberFormValues) => {
    const email = values.email?.trim().toLowerCase();
    // Une fiche déjà autorisée n'est jamais écrasée par une création (ROADMAP SEC-03).
    // `createMember` complète une demande en attente qui a le même email.
    if (members.some((member) => member.isAllowed && member.email?.toLowerCase() === email)) {
      setError({ message: "Un membre autorisé utilise déjà cet email.", context: "Autorisation utilisateur" });
      return;
    }

    try {
      const created = await createMember(values);
      sendWelcomeEmail(created);
      await onRefresh();
      closeModal();
      showToast({
        variant: "success",
        ...TOAST_MESSAGES.member.authorized(`${created.firstName} ${created.lastName}`),
      });
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Autorisation utilisateur",
      });
    }
  };

  const handleToggleAuthorization = async (isAllowed: boolean, values: MemberFormValues) => {
    if (!editing) return;

    try {
      const updated = await updateMember(editing.id, { ...values, isAllowed });
      if (isAllowed) sendWelcomeEmail(updated);
      await onRefresh();
      closeModal();
      showToast({
        variant: "success",
        ...TOAST_MESSAGES.member.authUpdated(isAllowed),
      });
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : "Une erreur est survenue.",
        context: "Modification de l'autorisation",
      });
    }
  };

  const handleSendPasswordReset = async (member: Member) => {
    const email = member.email?.trim().toLowerCase();
    if (!email) {
      showToast({
        variant: "error",
        title: TOAST_MESSAGES.member.passwordResetError.title,
        message: TOAST_MESSAGES.member.passwordResetNoEmail,
      });
      return;
    }

    if (sendingPasswordResetForId) return;

    setSendingPasswordResetForId(member.id);

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });

      if (resetError) {
        throw resetError;
      }

      const fullName = `${member.firstName} ${member.lastName}`.trim();
      showToast({
        variant: "success",
        ...TOAST_MESSAGES.member.passwordResetSent(fullName || email),
      });
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : TOAST_MESSAGES.member.passwordResetError.message,
        context: "Envoi du lien de réinitialisation",
      });
    } finally {
      setSendingPasswordResetForId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Membres</h1>
          <p className="text-sm text-gray-500 mt-1">
            {members.length} membre{members.length !== 1 ? "s" : ""}
          </p>
        </div>
        {permissions.createMembers && (
          <Button onClick={openCreate} className="w-full sm:w-auto">
            <UserPlus size={16} /> Ajouter
          </Button>
        )}
      </div>

      <FilterBar
        controls={[
          {
            id: "profil",
            label: "Profil",
            type: "select",
            value: roleFilter,
            options: [
              { value: "all", label: "Tous profils" },
              { value: "owner", label: "Propriétaires" },
              { value: "sub_member", label: "Famille & Amis" },
            ],
            onChange: (v: string) => setRoleFilter(v as RoleOption),
          },
          {
            id: "isAllowed",
            label: "Connexion",
            type: "select",
            value: isAllowedFilter,
            options: [
              { value: "all", label: "Toutes connexions" },
              { value: "yes", label: "Autorisé" },
              { value: "no", label: "Non autorisé" },
            ],
            onChange: (v: string) => setIsAllowedFilter(v as BoolFilter),
          },
          {
            id: "isEditor",
            label: "Rôle",
            type: "select",
            value: isEditorFilter,
            options: [
              { value: "all", label: "Tous rôles" },
              { value: "yes", label: "Validateur" },
              { value: "no", label: "Demandeur" },
            ],
            onChange: (v: string) => setIsEditorFilter(v as BoolFilter),
          },
        ]}
        onReset={() => {
          setRoleFilter("all");
          setIsAllowedFilter("all");
          setIsEditorFilter("all");
        }}
      />

      <MemberList
        members={filteredMembers}
        canEdit={permissions.editMembers}
        canDelete={permissions.deleteMembers}
        canSendPasswordReset={canSendPasswordReset}
        onSendPasswordReset={handleSendPasswordReset}
        sendingPasswordResetForId={sendingPasswordResetForId}
        onEdit={openEdit}
        onDelete={handleDelete}
      />

      <Modal isOpen={modalOpen} onClose={closeModal} title={editing ? "Modifier le membre" : "Nouveau membre"}>
        <MemberForm
          initialValues={editing ?? undefined}
          members={members}
          canEdit={permissions.editMembers}
          canToggleAuth={permissions.authorizeUsers}
          canChangeRole={permissions.changeMemberRoles}
          onSubmit={handleSubmit}
          onAuthorize={handleAuthorizeFromForm}
          onToggleAuthorization={editing ? handleToggleAuthorization : undefined}
          onCancel={closeModal}
          submitLabel={editing ? "Enregistrer" : "Créer"}
        />
      </Modal>

      <ConfirmDialog
        isOpen={memberToDelete !== null}
        title="Confirmer la suppression"
        message={memberToDelete ? `Supprimer ${memberToDelete.firstName} ${memberToDelete.lastName} ?` : "Supprimer ce membre ?"}
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        onConfirm={() => {
          void confirmDelete();
        }}
        onCancel={closeDeleteModal}
        loading={deletingMember}
      />
    </div>
  );
};
