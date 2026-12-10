// pagination.ts — Lecture complète d'une table, page par page

/** Nombre de lignes par page : la limite `max_rows` de l'API Supabase (`supabase/config.toml`). */
export const PAGE_SIZE = 1000;

type PageFetcher<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

/**
 * Lit toutes les lignes d'une requête, par pages de `PAGE_SIZE` (ROADMAP FIN-06) : au-delà de
 * 1000 lignes, l'API tronquait le résultat sans prévenir. La requête doit avoir un ordre
 * stable (terminé par `id`) pour qu'aucune ligne ne soit sautée ni lue deux fois.
 */
export const fetchAllPages = async <T>(fetchPage: PageFetcher<T>, pageSize = PAGE_SIZE): Promise<T[]> => {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
};
