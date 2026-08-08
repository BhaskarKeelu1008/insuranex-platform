export type ApiErrorBody = {
  success?: false;
  /** @deprecated Prefer messageCode — retained for Phase 2/3 clients */
  code: string;
  messageCode?: string;
  messageKey?: string;
  message: string;
  details?: unknown;
  errors?: unknown[];
  correlationId?: string;
};

export type ApiSuccessEnvelope<T> = {
  success?: true;
  messageCode?: string;
  messageKey?: string;
  message?: string;
  data: T;
};

export type PaginationQuery = {
  limit?: number;
  after?: string;
};

export type Paginated<T> = {
  items: T[];
  nextCursor?: string;
};

export class AppError extends Error {
  readonly messageKey?: string;

  constructor(
    readonly code: string,
    message: string,
    readonly statusCode: number,
    readonly details?: unknown,
    messageKey?: string,
  ) {
    super(message);
    this.name = 'AppError';
    this.messageKey = messageKey;
  }
}
