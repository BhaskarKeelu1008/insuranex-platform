/**
 * Recipient resolution — business modules register handlers.
 * Engine does not embed domain-specific SQL for every module.
 */

export type RecipientType =
  | 'USER'
  | 'CUSTOMER'
  | 'PRODUCER'
  | 'ROLE'
  | 'GROUP'
  | 'RESOURCE_OWNER'
  | 'ASSIGNED_USER'
  | 'DYNAMIC';

export type ResolvedRecipient = {
  type: RecipientType;
  userId?: string;
  address?: string;
  roleCode?: string;
};

export type RecipientResolveArgs = {
  tenantId: string;
  type: RecipientType;
  roleCode?: string;
  groupId?: string;
  context: Record<string, unknown>;
};

export type RecipientResolverHandler = (
  args: RecipientResolveArgs,
) => Promise<ResolvedRecipient[]> | ResolvedRecipient[];

export class NotificationRecipientResolver {
  private handlers = new Map<RecipientType, RecipientResolverHandler>();

  register(type: RecipientType, handler: RecipientResolverHandler) {
    this.handlers.set(type, handler);
  }

  async resolve(args: RecipientResolveArgs): Promise<ResolvedRecipient[]> {
    const handler = this.handlers.get(args.type) ?? defaultContextHandler;
    return handler(args);
  }
}

/** Default: read pre-resolved ids/emails from publish context. */
export const defaultContextHandler: RecipientResolverHandler = (args) => {
  const ctx = args.context;
  const out: ResolvedRecipient[] = [];

  const pushUser = (userId: unknown, address?: unknown) => {
    if (typeof userId === 'string' && userId) {
      out.push({
        type: args.type,
        userId,
        address: typeof address === 'string' ? address : undefined,
        roleCode: args.roleCode,
      });
    } else if (typeof address === 'string' && address) {
      out.push({ type: args.type, address, roleCode: args.roleCode });
    }
  };

  switch (args.type) {
    case 'ASSIGNED_USER':
      pushUser(ctx.assignedUserId, ctx.assignedUserEmail);
      break;
    case 'RESOURCE_OWNER':
      pushUser(ctx.ownerUserId, ctx.ownerUserEmail);
      break;
    case 'USER': {
      const ids = (ctx.recipientUserIds as string[] | undefined) ?? [];
      for (const id of ids) pushUser(id);
      if (typeof ctx.recipientUserId === 'string') pushUser(ctx.recipientUserId, ctx.recipientEmail);
      break;
    }
    case 'CUSTOMER':
      pushUser(ctx.customerUserId, ctx.customerEmail);
      if (!out.length && typeof ctx.customerEmail === 'string') {
        out.push({ type: 'CUSTOMER', address: ctx.customerEmail });
      }
      break;
    case 'PRODUCER':
      pushUser(ctx.producerUserId, ctx.producerEmail);
      break;
    case 'ROLE': {
      const roleUsers = (ctx.roleUserIds as string[] | undefined) ?? [];
      for (const id of roleUsers) pushUser(id);
      break;
    }
    case 'GROUP': {
      const groupUsers = (ctx.groupUserIds as string[] | undefined) ?? [];
      for (const id of groupUsers) pushUser(id);
      break;
    }
    case 'DYNAMIC': {
      const dynamic = (ctx.dynamicRecipients as ResolvedRecipient[] | undefined) ?? [];
      out.push(...dynamic);
      break;
    }
    default:
      break;
  }
  return out;
};

export function createDefaultRecipientResolver(): NotificationRecipientResolver {
  const resolver = new NotificationRecipientResolver();
  for (const type of [
    'USER',
    'CUSTOMER',
    'PRODUCER',
    'ROLE',
    'GROUP',
    'RESOURCE_OWNER',
    'ASSIGNED_USER',
    'DYNAMIC',
  ] as RecipientType[]) {
    resolver.register(type, defaultContextHandler);
  }
  return resolver;
}
