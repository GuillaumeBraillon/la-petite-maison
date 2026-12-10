import { useCallback } from "react";
import type { CreateSubMemberInput, Member } from "../types";
import { useToast } from "../contexts/ToastContext";
import { useAppDataContext } from "../contexts/AppDataContext";
import { createMember } from "../services/apiCrud";
import { TOAST_MESSAGES } from "../services/messageCatalog";

export const useCreateSubMember = () => {
  const { showToast } = useToast();
  const { refresh: onRefresh } = useAppDataContext();

  return useCallback(
    async (data: CreateSubMemberInput): Promise<Member> => {
      // En cas d'échec, l'erreur remonte au formulaire de location qui l'affiche (pas de toast en double, FE-03)
      const newMember = await createMember({
        firstName: data.firstName,
        lastName: data.lastName,
        label: data.label,
        role: data.role,
        email: undefined,
        address: undefined,
        ownerId: data.ownerId,
        isAllowed: false,
        isEditor: false,
        emailNotificationsEnabled: true,
      });

      await onRefresh();
      showToast({
        variant: "success",
        title: TOAST_MESSAGES.member.created.title,
        message: TOAST_MESSAGES.member.created.message,
      });

      return newMember;
    },
    [onRefresh, showToast]
  );
};
