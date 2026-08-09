/**
 * Shared list pagination helpers (Phase 15).
 * Query: ?page=1&pageSize=50
 */
export type PageParams = {
  page: number;
  pageSize: number;
  offset: number;
};

export type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export function parsePageParams(query: {
  page?: string | number;
  pageSize?: string | number;
  limit?: string | number;
}): PageParams {
  const pageRaw = Number(query.page ?? 1);
  const sizeRaw = Number(query.pageSize ?? query.limit ?? DEFAULT_PAGE_SIZE);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.floor(sizeRaw) : DEFAULT_PAGE_SIZE),
  );
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function buildPageMeta(page: number, pageSize: number, total: number): PageMeta {
  return {
    page,
    pageSize,
    total,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}
