import {
  assertPeriodOpen,
  buildJournalFromRule,
  formatJournalNumber,
  findPeriodForDate,
  selectHistoricalRuleVersion,
  type AccountingRuleDefinition,
  type PeriodStatus,
  type ResolvedAccount,
} from '@insuranex/accounting-engine';
import {
  accountingPeriods,
  accountingRules,
  accountingRuleVersions,
  auditLogs,
  chartOfAccounts,
  financialEvents,
  journalLines,
  journalNumberSequences,
  journals,
  payables,
  receivables,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, eq } from 'drizzle-orm';

import type { ClaimedFinancialEvent } from './claim';
import {
  classifyOutboxError,
  nextBackoffMs,
  type OutboxRetryConfig,
} from './policy';

async function allocateJournalNumber(db: Database, tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  return db.transaction(async (tx) => {
    const [seq] = await tx
      .select()
      .from(journalNumberSequences)
      .where(eq(journalNumberSequences.tenantId, tenantId))
      .for('update')
      .limit(1);
    if (!seq) throw new AppError('INTERNAL', 'Journal number sequence not seeded', 500);
    let next = seq.lastSequence + 1;
    let yearKey = seq.yearKey ?? year;
    if (seq.includeYear && yearKey !== year) {
      next = 1;
      yearKey = year;
    }
    await tx
      .update(journalNumberSequences)
      .set({ lastSequence: next, yearKey, updatedAt: new Date() })
      .where(and(eq(journalNumberSequences.id, seq.id), eq(journalNumberSequences.tenantId, tenantId)));
    return formatJournalNumber(
      {
        prefix: seq.prefix,
        includeYear: seq.includeYear,
        padding: seq.padding,
        lastSequence: next,
        channelCode: seq.channelCode,
      },
      next,
      yearKey,
    );
  });
}

/**
 * Post accounting for a claimed financial event.
 * Idempotent: if journalId already set, marks PROCESSED and returns.
 */
export async function processFinancialEventToJournal(
  db: Database,
  event: ClaimedFinancialEvent | typeof financialEvents.$inferSelect,
  userId: string | null,
): Promise<{ journalId: string }> {
  if (event.journalId) {
    await db
      .update(financialEvents)
      .set({
        processingStatus: 'PROCESSED',
        status: 'PROCESSED',
        lockedAt: null,
        lockedBy: null,
        processedAt: event.processedAt ?? new Date(),
        updatedAt: new Date(),
        errorCode: null,
        errorMessage: null,
      })
      .where(and(eq(financialEvents.id, event.id), eq(financialEvents.tenantId, event.tenantId)));
    return { journalId: event.journalId };
  }

  // Race: another worker may have posted between claim and process
  const [fresh] = await db
    .select()
    .from(financialEvents)
    .where(and(eq(financialEvents.id, event.id), eq(financialEvents.tenantId, event.tenantId)))
    .limit(1);
  if (fresh?.journalId) {
    await db
      .update(financialEvents)
      .set({
        processingStatus: 'PROCESSED',
        status: 'PROCESSED',
        lockedAt: null,
        lockedBy: null,
        processedAt: fresh.processedAt ?? new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(financialEvents.id, event.id), eq(financialEvents.tenantId, event.tenantId)));
    return { journalId: fresh.journalId };
  }

  const tenantId = event.tenantId;
  const periods = await db
    .select()
    .from(accountingPeriods)
    .where(eq(accountingPeriods.tenantId, tenantId));
  const period = findPeriodForDate(
    periods.map((p) => ({
      ...p,
      status: p.status as PeriodStatus,
    })),
    event.transactionDate,
  );
  if (!period) throw new AppError('NOT_FOUND', 'No accounting period for transaction date', 404);
  assertPeriodOpen(period.status as PeriodStatus);

  const rules = await db
    .select()
    .from(accountingRules)
    .where(and(eq(accountingRules.tenantId, tenantId), eq(accountingRules.eventType, event.eventType)));
  if (!rules.length) throw new Error('ACCOUNTING_RULE_NOT_FOUND');

  let selectedVersion: typeof accountingRuleVersions.$inferSelect | null = null;
  let selectedRule: (typeof rules)[0] | null = null;
  const meta = (event.metadata ?? {}) as Record<string, unknown>;

  for (const rule of rules) {
    const versions = await db
      .select()
      .from(accountingRuleVersions)
      .where(eq(accountingRuleVersions.ruleId, rule.id));
    const version = selectHistoricalRuleVersion(versions, event.transactionDate);
    if (!version) continue;
    const definition = version.definition as AccountingRuleDefinition;
    const match = definition.match ?? {};
    let ok = true;
    for (const [k, v] of Object.entries(match)) {
      if (String(meta[k] ?? '') !== String(v ?? '')) {
        ok = false;
        break;
      }
    }
    if (ok) {
      selectedVersion = version;
      selectedRule = rule;
      break;
    }
  }

  if (!selectedVersion) {
    for (const rule of rules) {
      const versions = await db
        .select()
        .from(accountingRuleVersions)
        .where(eq(accountingRuleVersions.ruleId, rule.id));
      const version = selectHistoricalRuleVersion(versions, event.transactionDate);
      if (version) {
        const definition = version.definition as AccountingRuleDefinition;
        if (!definition.match || Object.keys(definition.match).length === 0) {
          selectedVersion = version;
          selectedRule = rule;
          break;
        }
      }
    }
  }

  if (!selectedVersion || !selectedRule) throw new Error('ACCOUNTING_RULE_NOT_FOUND');

  const accounts = await db.select().from(chartOfAccounts).where(eq(chartOfAccounts.tenantId, tenantId));
  const accountsByCode = new Map<string, ResolvedAccount>(
    accounts.map((a) => [
      a.accountCode,
      {
        id: a.id,
        accountCode: a.accountCode,
        accountType: a.accountType,
        name: a.name,
      },
    ]),
  );

  const definition = selectedVersion.definition as AccountingRuleDefinition;
  const proposal = buildJournalFromRule({
    currencyCode: event.currencyCode,
    amounts: {
      amount: event.amount,
      adjustment: typeof meta.adjustment === 'string' ? meta.adjustment : undefined,
      tax: typeof meta.tax === 'string' ? meta.tax : undefined,
      fee: typeof meta.fee === 'string' ? meta.fee : undefined,
    },
    definition,
    accountsByCode,
    dimensions: {
      lob: meta.lob,
      product: meta.product,
      policyId: meta.policyId,
      claimId: meta.claimId,
    },
    description: `${event.eventType} / ${selectedRule.code}`,
    eventType: event.eventType,
    ruleCode: selectedRule.code,
  });

  const journalNumber = await allocateJournalNumber(db, tenantId);
  const [journal] = await db
    .insert(journals)
    .values({
      tenantId,
      journalNumber,
      accountingPeriodId: period.id,
      financialEventId: event.id,
      accountingRuleVersionId: selectedVersion.id,
      journalDate: event.transactionDate,
      sourceType: event.sourceModule,
      sourceId: event.sourceId,
      currencyCode: event.currencyCode,
      status: 'POSTED',
      description: `${event.eventType} — ${selectedRule.name}`,
      totalDebit: proposal.totalDebit,
      totalCredit: proposal.totalCredit,
      accountingTrace: {
        ...proposal.trace,
        financialEventId: event.id,
        correlationId: event.correlationId,
        ruleCode: selectedRule.code,
        ruleVersion: selectedVersion.versionNumber,
        periodCode: period.periodCode,
      },
      createdBy: userId,
      postedAt: new Date(),
      postedBy: userId,
    })
    .returning();

  await db.insert(journalLines).values(
    proposal.lines.map((l) => ({
      tenantId,
      journalId: journal!.id,
      lineNumber: l.lineNumber,
      accountId: l.accountId,
      accountCode: l.accountCode,
      description: l.description,
      debitAmount: l.debitAmount,
      creditAmount: l.creditAmount,
      currencyCode: l.currencyCode,
      dimensions: l.dimensions,
    })),
  );

  if (proposal.createReceivable) {
    await db.insert(receivables).values({
      tenantId,
      reference: journal!.journalNumber,
      counterpartyRef: typeof meta.customerId === 'string' ? meta.customerId : null,
      sourceType: event.sourceModule,
      sourceId: event.sourceId,
      currencyCode: event.currencyCode,
      amount: event.amount,
      outstandingAmount: event.amount,
      status: 'OPEN',
      journalId: journal!.id,
      metadata: meta,
    });
  }
  if (proposal.createPayable) {
    await db.insert(payables).values({
      tenantId,
      reference: journal!.journalNumber,
      sourceType: event.sourceModule,
      sourceId: event.sourceId,
      currencyCode: event.currencyCode,
      amount: event.amount,
      outstandingAmount: event.amount,
      status: 'OPEN',
      journalId: journal!.id,
      metadata: meta,
    });
  }

  await db
    .update(financialEvents)
    .set({
      processingStatus: 'PROCESSED',
      status: 'PROCESSED',
      journalId: journal!.id,
      processedAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      updatedAt: new Date(),
      errorCode: null,
      errorMessage: null,
    })
    .where(and(eq(financialEvents.id, event.id), eq(financialEvents.tenantId, event.tenantId)));

  await db.insert(auditLogs).values({
    tenantId,
    actorUserId: userId,
    action: 'EVENT_PROCESSED',
    resourceType: 'FINANCIAL_EVENT',
    resourceId: event.id,
    result: 'SUCCESS',
    metadata: {
      journalId: journal!.id,
      journalNumber,
      eventType: event.eventType,
      correlationId: event.correlationId,
      attemptCount: event.attemptCount,
    },
  });

  return { journalId: journal!.id };
}

export async function markFinancialEventFailure(
  db: Database,
  args: {
    event: ClaimedFinancialEvent | typeof financialEvents.$inferSelect;
    err: unknown;
    config: OutboxRetryConfig;
  },
): Promise<'RETRY' | 'DEAD'> {
  const classified = classifyOutboxError(args.err);
  const now = new Date();
  const attempts = args.event.attemptCount;
  const shouldDead =
    classified.class === 'NON_RETRYABLE' || attempts >= args.config.maxAttempts;

  if (shouldDead) {
    await db
      .update(financialEvents)
      .set({
        processingStatus: 'DEAD',
        failedAt: now,
        lockedAt: null,
        lockedBy: null,
        errorCode: classified.code,
        errorMessage: classified.message.slice(0, 2000),
        updatedAt: now,
      })
      .where(and(eq(financialEvents.id, args.event.id), eq(financialEvents.tenantId, args.event.tenantId)));

    await db.insert(auditLogs).values({
      tenantId: args.event.tenantId,
      actorUserId: args.event.actorUserId,
      action: 'EVENT_DEAD',
      resourceType: 'FINANCIAL_EVENT',
      resourceId: args.event.id,
      result: 'FAILURE',
      metadata: {
        errorCode: classified.code,
        attemptCount: attempts,
        correlationId: args.event.correlationId,
        class: classified.class,
      },
    });
    return 'DEAD';
  }

  const delay = nextBackoffMs(args.config, attempts);
  await db
    .update(financialEvents)
    .set({
      processingStatus: 'RETRY',
      availableAt: new Date(now.getTime() + delay),
      lockedAt: null,
      lockedBy: null,
      errorCode: classified.code,
      errorMessage: classified.message.slice(0, 2000),
      updatedAt: now,
    })
    .where(and(eq(financialEvents.id, args.event.id), eq(financialEvents.tenantId, args.event.tenantId)));

  await db.insert(auditLogs).values({
    tenantId: args.event.tenantId,
    actorUserId: args.event.actorUserId,
    action: 'EVENT_RETRY',
    resourceType: 'FINANCIAL_EVENT',
    resourceId: args.event.id,
    result: 'FAILURE',
    metadata: {
      errorCode: classified.code,
      attemptCount: attempts,
      nextDelayMs: delay,
      correlationId: args.event.correlationId,
    },
  });
  return 'RETRY';
}

export async function replayFinancialEvent(
  db: Database,
  args: {
    tenantId: string;
    eventId: string;
    actorUserId?: string | null;
  },
): Promise<typeof financialEvents.$inferSelect> {
  const [event] = await db
    .select()
    .from(financialEvents)
    .where(and(eq(financialEvents.id, args.eventId), eq(financialEvents.tenantId, args.tenantId)))
    .limit(1);
  if (!event) throw new AppError('NOT_FOUND', 'Financial event not found', 404);
  if (event.processingStatus !== 'DEAD' && event.processingStatus !== 'RETRY') {
    throw new AppError(
      'CONFLICT',
      `Only DEAD or RETRY events can be replayed (current: ${event.processingStatus})`,
      409,
    );
  }
  if (event.journalId) {
    throw new AppError('CONFLICT', 'Event already has a journal; replay not required', 409);
  }

  const now = new Date();
  const [updated] = await db
    .update(financialEvents)
    .set({
      processingStatus: 'PENDING',
      availableAt: now,
      attemptCount: 0,
      lockedAt: null,
      lockedBy: null,
      failedAt: null,
      errorCode: null,
      errorMessage: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(financialEvents.id, args.eventId),
        eq(financialEvents.tenantId, args.tenantId),
        eq(financialEvents.processingStatus, event.processingStatus),
      ),
    )
    .returning();

  if (!updated) throw new AppError('CONFLICT', 'Event state changed; retry replay', 409);

  await db.insert(auditLogs).values({
    tenantId: args.tenantId,
    actorUserId: args.actorUserId ?? null,
    action: 'EVENT_REPLAYED',
    resourceType: 'FINANCIAL_EVENT',
    resourceId: args.eventId,
    result: 'SUCCESS',
    metadata: {
      previousStatus: event.processingStatus,
      correlationId: event.correlationId,
      idempotencyKey: event.idempotencyKey,
    },
  });

  return updated;
}
