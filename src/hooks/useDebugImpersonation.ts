import { useEffect, useState } from "react";
import type { Member } from "../types";

const DEBUG_IMPERSONATION_STORAGE_KEY = "debug_impersonation_member_id";

/**
 * Mode développement : un admin peut « voir l'app comme » un autre membre pour tester
 * les rôles. Le choix est gardé dans le localStorage et oublié dès qu'il n'est plus valable.
 */
export const useDebugImpersonation = (currentMember: Member | null, members: Member[]) => {
  const [debugMemberId, setDebugMemberId] = useState<string | null>(null);
  const isDebugImpersonationEnabled = import.meta.env.DEV;
  const canUseDebugImpersonation = isDebugImpersonationEnabled && currentMember?.role === "admin";
  const impersonatedMember = canUseDebugImpersonation ? (members.find((member) => member.id === debugMemberId) ?? null) : null;
  const effectiveCurrentMember = impersonatedMember ?? currentMember;

  useEffect(() => {
    if (!isDebugImpersonationEnabled) return;

    const storedMemberId = window.localStorage.getItem(DEBUG_IMPERSONATION_STORAGE_KEY);
    if (storedMemberId) {
      setDebugMemberId(storedMemberId);
    }
  }, [isDebugImpersonationEnabled]);

  useEffect(() => {
    if (!isDebugImpersonationEnabled) return;

    if (!canUseDebugImpersonation) {
      window.localStorage.removeItem(DEBUG_IMPERSONATION_STORAGE_KEY);
      if (debugMemberId !== null) {
        setDebugMemberId(null);
      }
      return;
    }

    if (debugMemberId) {
      window.localStorage.setItem(DEBUG_IMPERSONATION_STORAGE_KEY, debugMemberId);
      return;
    }

    window.localStorage.removeItem(DEBUG_IMPERSONATION_STORAGE_KEY);
  }, [canUseDebugImpersonation, debugMemberId, isDebugImpersonationEnabled]);

  useEffect(() => {
    if (!canUseDebugImpersonation) return;

    if (debugMemberId && !members.some((member) => member.id === debugMemberId)) {
      setDebugMemberId(null);
      return;
    }

    if (debugMemberId && currentMember?.id === debugMemberId) {
      setDebugMemberId(null);
    }
  }, [canUseDebugImpersonation, currentMember, debugMemberId, members]);

  return { canUseDebugImpersonation, effectiveCurrentMember, setDebugMemberId };
};
