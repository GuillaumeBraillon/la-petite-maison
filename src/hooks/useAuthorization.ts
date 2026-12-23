import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../services/supabaseClient";
import { logger } from "../services/logger";
import { PUSH_MESSAGES } from "../services/messageCatalog";
import { getAuthProvider } from "../services/authProvider";
import { isLocalEnv } from "../utils/env";
import { mapMemberAccessFromDb, mapMemberAuthLinkToDb, mapPendingMemberToDb } from "../services/apiMappers";
import { MEMBER_ACCESS_COLUMNS, type DbMemberAccess } from "../services/dbTypes";
import type { MemberAccessRecord, MemberAuthLink } from "../types";

const NOT_FOUND_ERROR_CODE = "PGRST116";

const getErrorMessage = (err: unknown): string => {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim().length > 0) return err;
  if (typeof err === "object" && err !== null && "message" in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string" && message.trim().length > 0) {
      return message;
    }
  }
  return "Erreur lors de la vérification";
};

const notifyPendingMemberAccess = (params: { fullName: string | null; email: string }): void => {
  const { fullName, email } = params;
  // Comme les autres notifications : rien ne part vers la famille depuis un poste de développement.
  if (isLocalEnv()) return;

  supabase.functions
    .invoke("send-push", {
      body: {
        topic: "admins_and_owner_editors",
        payload: {
          type: "request_pending",
          title: PUSH_MESSAGES.memberAccess.pendingTitle,
          body: PUSH_MESSAGES.memberAccess.pendingBody({ fullName, email }),
        },
      },
    })
    .then(({ error }) => {
      if (error) {
        logger.error("Authorization pending notification error:", error);
      }
    })
    .catch((err: unknown) => {
      logger.error("Authorization pending notification exception:", err);
    });
};

/**
 * Vérifie que le compte connecté est un membre autorisé.
 * `isAuthorized` reste à `null` tant que la réponse n'est pas connue. Si la vérification échoue
 * (réseau, panne), `error` est renseigné et `retry` la relance : ce n'est pas un refus (AUDIT I8).
 */
export const useAuthorization = (session: Session | null) => {
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const currentEmailRef = useRef<string | null>(null);
  const lastCheckedEmailRef = useRef<string | null>(null);

  useEffect(() => {
    const normalizedEmail = session?.user?.email?.trim().toLowerCase() ?? null;
    const hasEmailChanged = currentEmailRef.current !== normalizedEmail;

    if (hasEmailChanged) {
      currentEmailRef.current = normalizedEmail;
      lastCheckedEmailRef.current = null;
      setError(null);
      setIsAuthorized(null);
      setLoading(normalizedEmail !== null);
    }

    if (!normalizedEmail) {
      setLoading(false);
      return;
    }

    if (lastCheckedEmailRef.current === normalizedEmail) {
      setLoading(false);
      return;
    }

    let isCancelled = false;

    const checkAuthorization = async (): Promise<void> => {
      try {
        setLoading(true);
        setError(null);

        if (!session?.user) {
          setLoading(false);
          return;
        }

        const currentUser = session.user;

        const userEmail = currentUser.email;
        const userName = currentUser.user_metadata?.full_name ?? currentUser.user_metadata?.name ?? null;
        const avatarUrl = currentUser.user_metadata?.avatar_url ?? currentUser.user_metadata?.picture ?? null;
        const authProvider = getAuthProvider(currentUser);

        const nameParts = userName?.trim().split(/\s+/) ?? [];
        const firstName = nameParts[0] ?? "";
        const lastName = nameParts.slice(1).join(" ");
        const fullName = `${firstName} ${lastName}`.trim();
        const label = userName ?? "Demande en attente";

        const { data: byAuthUserId, error: byAuthUserIdError } = await supabase
          .from("members")
          .select(MEMBER_ACCESS_COLUMNS)
          .eq("auth_user_id", currentUser.id)
          .maybeSingle();

        if (byAuthUserIdError) {
          throw byAuthUserIdError;
        }

        let authorizedUser: MemberAccessRecord | null = byAuthUserId ? mapMemberAccessFromDb(byAuthUserId as DbMemberAccess) : null;

        if (!authorizedUser) {
          const { data: byEmail, error: byEmailError } = await supabase
            .from("members")
            .select(MEMBER_ACCESS_COLUMNS)
            .ilike("email", normalizedEmail)
            .maybeSingle();

          if (byEmailError && byEmailError.code !== NOT_FOUND_ERROR_CODE) {
            throw byEmailError;
          }

          authorizedUser = byEmail ? mapMemberAccessFromDb(byEmail as DbMemberAccess) : null;
        }

        if (!authorizedUser) {
          const { error: insertError } = await supabase.from("members").insert(
            mapPendingMemberToDb({
              authUserId: currentUser.id,
              email: normalizedEmail,
              authProvider: authProvider ?? undefined,
              avatarUrl: avatarUrl ?? undefined,
              label,
              firstName,
              lastName,
            })
          );

          if (insertError) throw insertError;

          notifyPendingMemberAccess({
            fullName: fullName || null,
            email: normalizedEmail,
          });

          logger.debug("authorization", "Auto-création membre pending", {
            email: userEmail,
            userName,
            avatarUrl,
          });

          if (!isCancelled && currentEmailRef.current === normalizedEmail) {
            lastCheckedEmailRef.current = normalizedEmail;
            setIsAuthorized(false);
          }
          return;
        }

        const authorized = authorizedUser.isAllowed === true;

        const normalizedMemberEmail = authorizedUser.email?.trim().toLowerCase();
        const syncLink: MemberAuthLink = {};

        if (authorizedUser.authUserId !== currentUser.id) {
          syncLink.authUserId = currentUser.id;
        }

        if (normalizedMemberEmail !== normalizedEmail) {
          syncLink.email = normalizedEmail;
        }

        if (authProvider && authorizedUser.authProvider !== authProvider) {
          syncLink.authProvider = authProvider;
        }

        if (avatarUrl && avatarUrl !== authorizedUser.avatarUrl) {
          syncLink.avatarUrl = avatarUrl;
        }

        if (Object.keys(syncLink).length > 0) {
          const linkedNow = syncLink.authUserId !== undefined && !authorizedUser.authUserId && authorizedUser.isAllowed === false;

          const { error: syncError } = await supabase.from("members").update(mapMemberAuthLinkToDb(syncLink)).eq("id", authorizedUser.id);

          if (syncError) {
            logger.error("Authorization sync error:", syncError);
          } else if (linkedNow) {
            const existingFullName = [firstName, lastName].filter(Boolean).join(" ") || null;
            notifyPendingMemberAccess({
              fullName: existingFullName,
              email: normalizedEmail,
            });
          }
        }

        if (!isCancelled && currentEmailRef.current === normalizedEmail) {
          lastCheckedEmailRef.current = normalizedEmail;
          setIsAuthorized(authorized);
        }
      } catch (err: unknown) {
        const message = getErrorMessage(err);
        logger.error("Authorization check error:", err);

        if (!isCancelled && currentEmailRef.current === normalizedEmail) {
          setError(message);
        }
      } finally {
        if (!isCancelled && currentEmailRef.current === normalizedEmail) {
          setLoading(false);
        }
      }
    };

    void checkAuthorization();

    return () => {
      isCancelled = true;
    };
  }, [session, attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  // Le réseau revient : on réessaie sans attendre un clic.
  useEffect(() => {
    if (!error) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [error, retry]);

  return { isAuthorized, loading, error, retry };
};
