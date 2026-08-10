/**
 * Provider abstractions — vendor-agnostic.
 * Local console implementations for Phase 18; production SES/Meta/Twilio out of scope.
 */

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PUSH';

export type EmailSendRequest = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  idempotencyKey: string;
  correlationId?: string;
};

export type EmailSendResult = {
  providerMessageId: string;
  accepted: boolean;
};

export interface EmailProvider {
  readonly name: string;
  send(req: EmailSendRequest): Promise<EmailSendResult>;
}

export type SmsSendRequest = {
  to: string;
  body: string;
  idempotencyKey: string;
};

export interface SmsProvider {
  readonly name: string;
  send(req: SmsSendRequest): Promise<{ providerMessageId: string }>;
}

export type WhatsAppSendRequest = {
  to: string;
  body: string;
  idempotencyKey: string;
};

export interface WhatsAppProvider {
  readonly name: string;
  send(req: WhatsAppSendRequest): Promise<{ providerMessageId: string }>;
}

export type PushSendRequest = {
  userId: string;
  title: string;
  body: string;
  idempotencyKey: string;
};

export interface PushProvider {
  readonly name: string;
  send(req: PushSendRequest): Promise<{ providerMessageId: string }>;
}

/** Local/dev email — logs only, no network. */
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = 'console';
  private readonly sent = new Set<string>();

  async send(req: EmailSendRequest): Promise<EmailSendResult> {
    if (this.sent.has(req.idempotencyKey)) {
      return { providerMessageId: `console-dup-${req.idempotencyKey}`, accepted: true };
    }
    this.sent.add(req.idempotencyKey);
    console.log(
      `[ConsoleEmailProvider] to=${req.to} subject=${req.subject} idempotency=${req.idempotencyKey}`,
    );
    return { providerMessageId: `console-email-${Date.now()}`, accepted: true };
  }
}

/** Fail-on-demand provider for retry tests. */
export class FailingEmailProvider implements EmailProvider {
  readonly name = 'failing';
  constructor(private readonly failUntilAttempt: number = Number.POSITIVE_INFINITY) {}
  private attempts = 0;

  async send(_req: EmailSendRequest): Promise<EmailSendResult> {
    this.attempts += 1;
    if (this.attempts < this.failUntilAttempt) {
      throw new Error('NOTIFICATION_PROVIDER_UNAVAILABLE');
    }
    return { providerMessageId: `failing-recovered-${this.attempts}`, accepted: true };
  }
}

export class ConsoleSmsProvider implements SmsProvider {
  readonly name = 'console';
  async send(req: SmsSendRequest) {
    console.log(`[ConsoleSmsProvider] to=${req.to} body=${req.body.slice(0, 80)}`);
    return { providerMessageId: `console-sms-${Date.now()}` };
  }
}

export class ConsoleWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'console';
  async send(req: WhatsAppSendRequest) {
    console.log(`[ConsoleWhatsAppProvider] to=${req.to}`);
    return { providerMessageId: `console-wa-${Date.now()}` };
  }
}

export class NoopPushProvider implements PushProvider {
  readonly name = 'noop';
  async send(req: PushSendRequest) {
    console.log(`[NoopPushProvider] user=${req.userId} title=${req.title}`);
    return { providerMessageId: `noop-push-${Date.now()}` };
  }
}

export type ProviderBundle = {
  email: EmailProvider;
  sms: SmsProvider;
  whatsapp: WhatsAppProvider;
  push: PushProvider;
};

export function createDefaultProviders(): ProviderBundle {
  return {
    email: new ConsoleEmailProvider(),
    sms: new ConsoleSmsProvider(),
    whatsapp: new ConsoleWhatsAppProvider(),
    push: new NoopPushProvider(),
  };
}
