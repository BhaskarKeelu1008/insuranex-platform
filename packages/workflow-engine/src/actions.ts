/**
 * Action dispatcher registry — modules register handlers; engine only knows keys.
 */
import type { WorkflowActionConfig, WorkflowActionHandler, WorkflowContext } from './types';

export class WorkflowActionDispatcher {
  private handlers = new Map<string, WorkflowActionHandler>();

  register(actionKey: string, handler: WorkflowActionHandler) {
    this.handlers.set(actionKey, handler);
  }

  has(actionKey: string) {
    return this.handlers.has(actionKey);
  }

  async dispatch(args: {
    actions: WorkflowActionConfig[] | undefined;
    tenantId: string;
    resourceType: string;
    resourceId: string;
    workflowInstanceId: string;
    actorUserId?: string | null;
    context: WorkflowContext;
    idempotencyKeyPrefix: string;
  }) {
    if (!args.actions?.length) return;
    for (const action of args.actions) {
      const handler = this.handlers.get(action.key);
      if (!handler) {
        // Unknown action keys are ignored at runtime (configuration may reference future handlers).
        continue;
      }
      await handler({
        actionKey: action.key,
        params: action.params,
        tenantId: args.tenantId,
        resourceType: args.resourceType,
        resourceId: args.resourceId,
        workflowInstanceId: args.workflowInstanceId,
        actorUserId: args.actorUserId,
        context: args.context,
        idempotencyKey: `${args.idempotencyKeyPrefix}:${action.key}`,
      });
    }
  }
}

export function createNoopNotificationEmitter() {
  return async () => undefined;
}
