import { Inject, Injectable } from '@nestjs/common';
import {
  assertCanPost,
  assertCanReverse,
  assertJournalMutable,
  assertPeriodOpen,
  buildReversalLines,
  formatJournalNumber,
  type PeriodStatus,
} from '@insuranex/accounting-engine';
import {
  accountingPeriods,
  accountingRules,
  accountingRuleVersions,
  chartOfAccounts,
  financialEvents,
  journalLines,
  journalNumberSequences,
  journalReversals,
  journals,
  payables,
  receivables,
  type Database,
} from '@insuranex/database';
import {
  enqueueFinancialEvent,
  processFinancialEventToJournal,
  replayFinancialEvent,
  type DbExecutor,
} from '@insuranex/finance-outbox';
import {
  currencyScale,
  moneyAdd,
  moneyFromDecimal,
  moneySub,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type {
  CreateAccountDto,
  CreatePeriodDto,
  CreateRuleDto,
  IngestEventDto,
  ReverseJournalDto,
  UpdateAccountDto,
} from './finance.dto';

@Injectable()
export class FinanceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  // ── Accounts ──────────────────────────────────────────────

  async listAccounts() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(chartOfAccounts)
      .where(eq(chartOfAccounts.tenantId, tenantId))
      .orderBy(asc(chartOfAccounts.accountCode));
    return { items };
  }

  async createAccount(dto: CreateAccountDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(chartOfAccounts)
      .values({
        tenantId,
        accountCode: dto.accountCode,
        name: dto.name,
        nameKey: dto.nameKey ?? `finance.account.${dto.accountCode}`,
        accountType: dto.accountType,
        parentAccountId: dto.parentAccountId ?? null,
        currencyCode: dto.currencyCode ?? null,
        createdBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'FINANCE_ACCOUNT',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { accountCode: dto.accountCode },
    });
    return { account: row };
  }

  async updateAccount(id: string, dto: UpdateAccountDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .update(chartOfAccounts)
      .set({
        ...(dto.name != null ? { name: dto.name } : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
        ...(dto.parentAccountId !== undefined ? { parentAccountId: dto.parentAccountId } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(chartOfAccounts.id, id), eq(chartOfAccounts.tenantId, tenantId)))
      .returning();
    if (!row) throw new AppError('NOT_FOUND', 'Account not found', 404);
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'FINANCE_ACCOUNT',
      resourceId: id,
      result: 'SUCCESS',
    });
    return { account: row };
  }

  // ── Periods ───────────────────────────────────────────────

  async listPeriods() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(accountingPeriods)
      .where(eq(accountingPeriods.tenantId, tenantId))
      .orderBy(desc(accountingPeriods.startsOn));
    return { items };
  }

  async createPeriod(dto: CreatePeriodDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(accountingPeriods)
      .values({
        tenantId,
        periodCode: dto.periodCode,
        name: dto.name,
        startsOn: new Date(dto.startsOn),
        endsOn: new Date(dto.endsOn),
        status: 'OPEN',
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'ACCOUNTING_PERIOD',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { periodCode: dto.periodCode },
    });
    return { period: row };
  }

  async closePeriod(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .update(accountingPeriods)
      .set({ status: 'CLOSED', closedAt: new Date(), closedBy: userId, updatedAt: new Date() })
      .where(and(eq(accountingPeriods.id, id), eq(accountingPeriods.tenantId, tenantId)))
      .returning();
    if (!row) throw new AppError('NOT_FOUND', 'Period not found', 404);
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'ACCOUNTING_PERIOD',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { status: 'CLOSED' },
    });
    return { period: row };
  }

  async reopenPeriod(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .update(accountingPeriods)
      .set({ status: 'OPEN', closedAt: null, closedBy: null, updatedAt: new Date() })
      .where(and(eq(accountingPeriods.id, id), eq(accountingPeriods.tenantId, tenantId)))
      .returning();
    if (!row) throw new AppError('NOT_FOUND', 'Period not found', 404);
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'ACCOUNTING_PERIOD',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { status: 'OPEN', reopenedBy: userId },
    });
    return { period: row };
  }

  // ── Rules ─────────────────────────────────────────────────

  async listRules() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(accountingRules)
      .where(eq(accountingRules.tenantId, tenantId))
      .orderBy(asc(accountingRules.code));
    return { items };
  }

  async createRule(dto: CreateRuleDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [rule] = await this.db
      .insert(accountingRules)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        eventType: dto.eventType,
        status: 'DRAFT',
        currentVersionNumber: 1,
        createdBy: userId,
      })
      .returning();
    const [version] = await this.db
      .insert(accountingRuleVersions)
      .values({
        tenantId,
        ruleId: rule!.id,
        versionNumber: 1,
        status: 'DRAFT',
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date(),
        definition: dto.definition,
        createdBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'ACCOUNTING_RULE',
      resourceId: rule!.id,
      result: 'SUCCESS',
      metadata: { code: dto.code },
    });
    return { rule, version };
  }

  async publishRule(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [rule] = await this.db
      .select()
      .from(accountingRules)
      .where(and(eq(accountingRules.id, id), eq(accountingRules.tenantId, tenantId)))
      .limit(1);
    if (!rule) throw new AppError('NOT_FOUND', 'Rule not found', 404);
    const [version] = await this.db
      .select()
      .from(accountingRuleVersions)
      .where(
        and(
          eq(accountingRuleVersions.ruleId, id),
          eq(accountingRuleVersions.versionNumber, rule.currentVersionNumber),
        ),
      )
      .limit(1);
    if (!version) throw new AppError('NOT_FOUND', 'Rule version not found', 404);
    await this.db
      .update(accountingRuleVersions)
      .set({ status: 'PUBLISHED', publishedAt: new Date() })
      .where(
        and(eq(accountingRuleVersions.id, version.id), eq(accountingRuleVersions.tenantId, tenantId)),
      );
    await this.db
      .update(accountingRules)
      .set({ status: 'PUBLISHED', updatedAt: new Date() })
      .where(and(eq(accountingRules.id, id), eq(accountingRules.tenantId, tenantId)));
    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'ACCOUNTING_RULE',
      resourceId: id,
      result: 'SUCCESS',
    });
    return { ruleId: id, versionId: version.id };
  }

  // ── Events / ingest ───────────────────────────────────────

  async listEvents(query?: { page?: string | number; pageSize?: string | number }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const where = eq(financialEvents.tenantId, tenantId);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(financialEvents)
      .where(where);
    const items = await this.db
      .select()
      .from(financialEvents)
      .where(where)
      .orderBy(desc(financialEvents.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  /** Outbox operational view (PENDING / RETRY / PROCESSING / DEAD / PROCESSED). */
  async listOutboxEvents(status?: string, query?: { page?: string | number; pageSize?: string | number }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const statuses = status
      ? [status]
      : ['PENDING', 'RETRY', 'PROCESSING', 'DEAD', 'PROCESSED'];
    const where = and(eq(financialEvents.tenantId, tenantId), inArray(financialEvents.processingStatus, statuses));
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(financialEvents)
      .where(where);
    const items = await this.db
      .select()
      .from(financialEvents)
      .where(where)
      .orderBy(desc(financialEvents.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getOutboxEvent(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [event] = await this.db
      .select()
      .from(financialEvents)
      .where(and(eq(financialEvents.id, id), eq(financialEvents.tenantId, tenantId)))
      .limit(1);
    if (!event) throw new AppError('NOT_FOUND', 'Financial event not found', 404);
    return { event };
  }

  async replayOutboxEvent(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const event = await replayFinancialEvent(this.db, {
      tenantId,
      eventId: id,
      actorUserId: userId,
    });
    await this.audit.write({
      action: 'EVENT_REPLAYED',
      resourceType: 'FINANCIAL_EVENT',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { correlationId: event.correlationId, processingStatus: event.processingStatus },
    });
    return { event };
  }

  /**
   * Manual Studio ingest — enqueues a durable PENDING outbox event (worker posts journals).
   * Idempotent by (tenantId, idempotencyKey).
   */
  async ingestEvent(dto: IngestEventDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    return this.enqueueEventInternal({
      tenantId,
      userId,
      dto,
    });
  }

  /**
   * Enqueue a financial outbox event. Prefer calling inside the business DB transaction.
   * Never posts journals synchronously — worker is authoritative for posting.
   */
  async enqueueEventInternal(args: {
    tenantId: string;
    userId?: string | null;
    dto: IngestEventDto;
    /** Optional transaction / executor — required for atomic business+outbox commits. */
    db?: DbExecutor;
  }) {
    const { tenantId, userId, dto } = args;
    const executor = args.db ?? this.db;
    const result = await enqueueFinancialEvent(executor, {
      tenantId,
      userId,
      eventType: dto.eventType,
      sourceModule: dto.sourceModule,
      sourceId: dto.sourceId,
      currencyCode: dto.currencyCode,
      amount: dto.amount,
      idempotencyKey: dto.idempotencyKey,
      transactionDate: dto.transactionDate,
      tax: dto.tax,
      fee: dto.fee,
      adjustment: dto.adjustment,
      metadata: dto.metadata,
      correlationId:
        typeof dto.metadata?.correlationId === 'string'
          ? dto.metadata.correlationId
          : RequestContext.tryGet()?.correlationId,
      aggregateType:
        typeof dto.metadata?.aggregateType === 'string'
          ? dto.metadata.aggregateType
          : dto.sourceModule,
      aggregateId:
        typeof dto.metadata?.aggregateId === 'string' ? dto.metadata.aggregateId : dto.sourceId,
    });

    if (result.created && !args.db) {
      await this.audit.write({
        action: 'EVENT_CREATED',
        resourceType: 'FINANCIAL_EVENT',
        resourceId: result.event.id,
        result: 'SUCCESS',
        tenantId,
        actorUserId: userId,
        metadata: {
          eventType: dto.eventType,
          sourceModule: dto.sourceModule,
          sourceId: dto.sourceId,
          correlationId: result.event.correlationId,
          idempotent: false,
        },
      });
    }

    return {
      event: result.event,
      journal: result.event.journalId ? await this.getJournal(result.event.journalId) : null,
      idempotent: result.idempotent,
    };
  }

  /** @deprecated Prefer enqueueEventInternal — kept for call-site migration. */
  async ingestEventInternal(args: {
    tenantId: string;
    userId?: string | null;
    dto: IngestEventDto;
    db?: DbExecutor;
  }) {
    return this.enqueueEventInternal(args);
  }

  /** Process a single event immediately (tests / ops). Prefer worker in production. */
  async processEventNow(eventId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [event] = await this.db
      .select()
      .from(financialEvents)
      .where(and(eq(financialEvents.id, eventId), eq(financialEvents.tenantId, tenantId)))
      .limit(1);
    if (!event) throw new AppError('NOT_FOUND', 'Financial event not found', 404);
    const { journalId } = await processFinancialEventToJournal(this.db, event, event.actorUserId);
    return this.getJournal(journalId);
  }

  // ── Journals ──────────────────────────────────────────────

  async listJournals(query?: { page?: string | number; pageSize?: string | number }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const where = eq(journals.tenantId, tenantId);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(journals)
      .where(where);
    const items = await this.db
      .select()
      .from(journals)
      .where(where)
      .orderBy(desc(journals.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getJournal(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [journal] = await this.db
      .select()
      .from(journals)
      .where(and(eq(journals.id, id), eq(journals.tenantId, tenantId)))
      .limit(1);
    if (!journal) throw new AppError('NOT_FOUND', 'Journal not found', 404);
    const lines = await this.db
      .select()
      .from(journalLines)
      .where(eq(journalLines.journalId, id))
      .orderBy(asc(journalLines.lineNumber));
    return { journal, lines };
  }

  async postJournal(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const detail = await this.getJournal(id);
    assertCanPost(detail.journal.status);
    const [period] = await this.db
      .select()
      .from(accountingPeriods)
      .where(eq(accountingPeriods.id, detail.journal.accountingPeriodId))
      .limit(1);
    if (!period) throw new AppError('NOT_FOUND', 'Period not found', 404);
    assertPeriodOpen(period.status as PeriodStatus);
    assertJournalMutable(detail.journal.status);

    const [updated] = await this.db
      .update(journals)
      .set({ status: 'POSTED', postedAt: new Date(), postedBy: userId, updatedAt: new Date() })
      .where(and(eq(journals.id, id), eq(journals.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'POST',
      resourceType: 'JOURNAL',
      resourceId: id,
      result: 'SUCCESS',
    });
    return { journal: updated };
  }

  async reverseJournal(id: string, dto: ReverseJournalDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const detail = await this.getJournal(id);
    assertCanReverse(detail.journal.status);

    const [period] = await this.db
      .select()
      .from(accountingPeriods)
      .where(eq(accountingPeriods.id, detail.journal.accountingPeriodId))
      .limit(1);
    if (!period) throw new AppError('NOT_FOUND', 'Period not found', 404);
    assertPeriodOpen(period.status as PeriodStatus);

    const reversedLines = buildReversalLines(detail.lines);
    const journalNumber = await this.allocateJournalNumber(tenantId);
    const [reversal] = await this.db
      .insert(journals)
      .values({
        tenantId,
        journalNumber,
        accountingPeriodId: detail.journal.accountingPeriodId,
        journalDate: new Date(),
        sourceType: detail.journal.sourceType,
        sourceId: detail.journal.sourceId,
        currencyCode: detail.journal.currencyCode,
        status: 'POSTED',
        description: `Reversal of ${detail.journal.journalNumber}${dto.reason ? `: ${dto.reason}` : ''}`,
        totalDebit: detail.journal.totalCredit,
        totalCredit: detail.journal.totalDebit,
        accountingTrace: {
          reverses: detail.journal.journalNumber,
          reason: dto.reason ?? null,
        },
        createdBy: userId,
        postedAt: new Date(),
        postedBy: userId,
        reversesJournalId: id,
      })
      .returning();

    await this.db.insert(journalLines).values(
      reversedLines.map((l) => ({
        tenantId,
        journalId: reversal!.id,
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

    await this.db.insert(journalReversals).values({
      tenantId,
      originalJournalId: id,
      reversalJournalId: reversal!.id,
      reason: dto.reason,
      createdBy: userId,
    });

    await this.db
      .update(journals)
      .set({
        status: 'REVERSED',
        reversedByJournalId: reversal!.id,
        updatedAt: new Date(),
      })
      .where(and(eq(journals.id, id), eq(journals.tenantId, tenantId)));

    await this.audit.write({
      action: 'REVERSE',
      resourceType: 'JOURNAL',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { reversalJournalId: reversal!.id },
    });

    return this.getJournal(reversal!.id);
  }

  // ── Ledger / reports ──────────────────────────────────────

  async generalLedger(opts?: { accountId?: string; periodId?: string }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const conditions = [eq(journalLines.tenantId, tenantId), eq(journals.status, 'POSTED')];
    if (opts?.accountId) conditions.push(eq(journalLines.accountId, opts.accountId));
    if (opts?.periodId) conditions.push(eq(journals.accountingPeriodId, opts.periodId));

    const rows = await this.db
      .select({
        accountId: journalLines.accountId,
        accountCode: journalLines.accountCode,
        totalDebit: sql<string>`coalesce(sum(${journalLines.debitAmount}::numeric), 0)`,
        totalCredit: sql<string>`coalesce(sum(${journalLines.creditAmount}::numeric), 0)`,
        currencyCode: journalLines.currencyCode,
      })
      .from(journalLines)
      .innerJoin(journals, eq(journalLines.journalId, journals.id))
      .where(and(...conditions))
      .groupBy(journalLines.accountId, journalLines.accountCode, journalLines.currencyCode)
      .orderBy(asc(journalLines.accountCode));

    const accounts = await this.db
      .select()
      .from(chartOfAccounts)
      .where(eq(chartOfAccounts.tenantId, tenantId));
    const nameById = new Map(accounts.map((a) => [a.id, a.name]));

    const items = rows.map((r) => {
      const scale = currencyScale(r.currencyCode);
      const debitM = moneyFromDecimal(r.totalDebit || '0', r.currencyCode, scale);
      const creditM = moneyFromDecimal(r.totalCredit || '0', r.currencyCode, scale);
      const closing = moneySub(debitM, creditM);
      return {
        accountId: r.accountId,
        accountCode: r.accountCode,
        accountName: nameById.get(r.accountId) ?? r.accountCode,
        openingBalance: moneyToDecimalString(moneyZero(r.currencyCode, scale)),
        debit: moneyToDecimalString(debitM),
        credit: moneyToDecimalString(creditM),
        closingBalance: moneyToDecimalString(closing),
        currencyCode: r.currencyCode,
      };
    });

    return { items };
  }

  async trialBalance(periodId?: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const conditions = [eq(journals.tenantId, tenantId), eq(journals.status, 'POSTED')];
    if (periodId) conditions.push(eq(journals.accountingPeriodId, periodId));

    const rows = await this.db
      .select({
        accountCode: journalLines.accountCode,
        accountId: journalLines.accountId,
        totalDebit: sql<string>`coalesce(sum(${journalLines.debitAmount}::numeric), 0)`,
        totalCredit: sql<string>`coalesce(sum(${journalLines.creditAmount}::numeric), 0)`,
        currencyCode: journalLines.currencyCode,
      })
      .from(journalLines)
      .innerJoin(journals, eq(journalLines.journalId, journals.id))
      .where(and(...conditions))
      .groupBy(journalLines.accountCode, journalLines.accountId, journalLines.currencyCode)
      .orderBy(asc(journalLines.accountCode));

    const accounts = await this.db
      .select()
      .from(chartOfAccounts)
      .where(eq(chartOfAccounts.tenantId, tenantId));
    const nameById = new Map(accounts.map((a) => [a.id, a.name]));

    const debitByCurrency = new Map<string, ReturnType<typeof moneyZero>>();
    const creditByCurrency = new Map<string, ReturnType<typeof moneyZero>>();
    const items = rows.map((r) => {
      const scale = currencyScale(r.currencyCode);
      const debitM = moneyFromDecimal(r.totalDebit || '0', r.currencyCode, scale);
      const creditM = moneyFromDecimal(r.totalCredit || '0', r.currencyCode, scale);
      const prevDebit = debitByCurrency.get(r.currencyCode) ?? moneyZero(r.currencyCode, scale);
      const prevCredit = creditByCurrency.get(r.currencyCode) ?? moneyZero(r.currencyCode, scale);
      debitByCurrency.set(r.currencyCode, moneyAdd(prevDebit, debitM));
      creditByCurrency.set(r.currencyCode, moneyAdd(prevCredit, creditM));
      return {
        accountId: r.accountId,
        accountCode: r.accountCode,
        accountName: nameById.get(r.accountId) ?? r.accountCode,
        debit: moneyToDecimalString(debitM),
        credit: moneyToDecimalString(creditM),
        balance: moneyToDecimalString(moneySub(debitM, creditM)),
        currencyCode: r.currencyCode,
        totalDebit: r.totalDebit,
        totalCredit: r.totalCredit,
      };
    });

    const primaryCurrency = rows[0]?.currencyCode ?? 'USD';
    const debitSum = debitByCurrency.get(primaryCurrency) ?? moneyZero(primaryCurrency, currencyScale(primaryCurrency));
    const creditSum =
      creditByCurrency.get(primaryCurrency) ?? moneyZero(primaryCurrency, currencyScale(primaryCurrency));
    const balanced =
      debitByCurrency.size <= 1 &&
      creditByCurrency.size <= 1 &&
      moneyToDecimalString(debitSum) === moneyToDecimalString(creditSum);

    return {
      currencyCode: primaryCurrency,
      items,
      totals: {
        debit: moneyToDecimalString(debitSum),
        credit: moneyToDecimalString(creditSum),
        balanced,
      },
      totalDebit: moneyToDecimalString(debitSum),
      totalCredit: moneyToDecimalString(creditSum),
      balanced,
    };
  }

  async accountStatement(accountId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [account] = await this.db
      .select()
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.id, accountId), eq(chartOfAccounts.tenantId, tenantId)))
      .limit(1);
    if (!account) throw new AppError('NOT_FOUND', 'Account not found', 404);

    const rows = await this.db
      .select({
        journalId: journals.id,
        journalNumber: journals.journalNumber,
        journalDate: journals.journalDate,
        description: journalLines.description,
        debitAmount: journalLines.debitAmount,
        creditAmount: journalLines.creditAmount,
        currencyCode: journalLines.currencyCode,
      })
      .from(journalLines)
      .innerJoin(journals, eq(journalLines.journalId, journals.id))
      .where(
        and(
          eq(journalLines.tenantId, tenantId),
          eq(journalLines.accountId, accountId),
          eq(journals.status, 'POSTED'),
        ),
      )
      .orderBy(asc(journals.journalDate));

    const currencyCode = rows[0]?.currencyCode ?? account.currencyCode ?? 'USD';
    const scale = currencyScale(currencyCode);
    let running = moneyZero(currencyCode, scale);
    const lines = rows.map((r) => {
      const debitM = moneyFromDecimal(r.debitAmount || '0', r.currencyCode, currencyScale(r.currencyCode));
      const creditM = moneyFromDecimal(r.creditAmount || '0', r.currencyCode, currencyScale(r.currencyCode));
      running = moneyAdd(running, moneySub(debitM, creditM));
      return {
        date: r.journalDate,
        journalId: r.journalId,
        journalNumber: r.journalNumber,
        description: r.description,
        debit: r.debitAmount,
        credit: r.creditAmount,
        runningBalance: moneyToDecimalString(running),
        currencyCode: r.currencyCode,
      };
    });
    return { account, lines };
  }

  async listReceivables() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(receivables)
      .where(eq(receivables.tenantId, tenantId))
      .orderBy(desc(receivables.createdAt));
    return { items };
  }

  async listPayables() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(payables)
      .where(eq(payables.tenantId, tenantId))
      .orderBy(desc(payables.createdAt));
    return { items };
  }

  async dashboard() {
    const { tenantId } = RequestContext.requirePrincipal();
    const tb = await this.trialBalance();
    const byCode = new Map(tb.items.map((i) => [i.accountCode, i]));
    const recv = await this.db
      .select({
        outstanding: sql<string>`coalesce(sum(${receivables.outstandingAmount}::numeric), 0)`,
      })
      .from(receivables)
      .where(and(eq(receivables.tenantId, tenantId), eq(receivables.status, 'OPEN')));
    const pay = await this.db
      .select({
        outstanding: sql<string>`coalesce(sum(${payables.outstandingAmount}::numeric), 0)`,
      })
      .from(payables)
      .where(and(eq(payables.tenantId, tenantId), eq(payables.status, 'OPEN')));

    // Presentation KPIs mapped to seeded demo chart codes (finance-seed).
    // Authoritative postings still use accounting_rules configuration — not these literals.
    const credit = (code: string) => byCode.get(code)?.totalCredit ?? '0';
    const debit = (code: string) => byCode.get(code)?.totalDebit ?? '0';

    return {
      currencyCode: tb.currencyCode,
      grossWrittenPremium: credit('4100'),
      premiumReceivable: debit('1200'),
      claimsExpense: debit('5100'),
      claimsPayable: credit('2100'),
      reinsuranceCeded: debit('4300'),
      outstandingReceivables: recv[0]?.outstanding ?? '0',
      outstandingPayables: pay[0]?.outstanding ?? '0',
      trialBalanceBalanced: tb.totals.balanced,
    };
  }

  private async allocateJournalNumber(tenantId: string): Promise<string> {
    const year = new Date().getFullYear();
    return this.db.transaction(async (tx) => {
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
}
