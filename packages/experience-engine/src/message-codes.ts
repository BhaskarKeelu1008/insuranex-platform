/** Stable message codes — never translate these identifiers. */
export const MESSAGE_CODES = {
  VALIDATION_REQUIRED: 'VALIDATION_REQUIRED',
  VALIDATION_INVALID: 'VALIDATION_INVALID',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  DUPLICATE_RESOURCE: 'DUPLICATE_RESOURCE',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  CONFIGURATION_IMMUTABLE: 'CONFIGURATION_IMMUTABLE',
  TENANT_ACCESS_DENIED: 'TENANT_ACCESS_DENIED',
  DOCUMENT_RENDERER_UNAVAILABLE: 'DOCUMENT_RENDERER_UNAVAILABLE',
  USER_CREATED: 'USER_CREATED',
  USER_UPDATED: 'USER_UPDATED',
  FORM_CREATED: 'FORM_CREATED',
  FORM_UPDATED: 'FORM_UPDATED',
  EXPERIENCE_UPDATED: 'EXPERIENCE_UPDATED',
} as const;

export type MessageCode = (typeof MESSAGE_CODES)[keyof typeof MESSAGE_CODES];

/** Stable message keys for TranslationService. */
export const MESSAGE_KEYS: Record<MessageCode, string> = {
  VALIDATION_REQUIRED: 'validation.required',
  VALIDATION_INVALID: 'validation.invalid',
  RESOURCE_NOT_FOUND: 'resource.notFound',
  UNAUTHORIZED: 'auth.unauthorized',
  FORBIDDEN: 'auth.forbidden',
  DUPLICATE_RESOURCE: 'resource.duplicate',
  INVALID_STATUS_TRANSITION: 'config.invalidStatusTransition',
  CONFIGURATION_IMMUTABLE: 'config.immutable',
  TENANT_ACCESS_DENIED: 'tenant.accessDenied',
  DOCUMENT_RENDERER_UNAVAILABLE: 'document.rendererUnavailable',
  USER_CREATED: 'user.created',
  USER_UPDATED: 'user.updated',
  FORM_CREATED: 'form.created',
  FORM_UPDATED: 'form.updated',
  EXPERIENCE_UPDATED: 'experience.updated',
};
