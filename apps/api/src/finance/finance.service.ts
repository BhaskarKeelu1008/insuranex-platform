import { Inject, Injectable } from '@nestjs/common';
import {
  assertCanPost,
  assertCanReverse,
  assertJournalMutable,
  assertPeriodOpen,
  buildFinancialEventIdempotencyKey,
  buildJournalFromRule,
  buildReversalLines,
  findPeriodForDate,
  formatJournalNumber,
  selectHistoricalRuleVersion,
  type AccountingRuleDefinition,
  type PeriodStatus,
  type ResolvedAccount,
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
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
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
      .where(eq(accountingRuleVersions.id, version.id));
    await this.db
      .update(accountingRules)
      .set({ status: 'PUBLISHED', updatedAt: new Date() })
      .where(eq(accountingRules.id, id));
    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'ACCOUNTING_RULE',
      resourceId: id,
      result: 'SUCCESS',
    });
    return { ruleId: id, versionId: version.id };
  }

  // ── Events / ingest ───────────────────────────────────────

  async listEvents() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(financialEvents)
      .where(eq(financialEvents.tenantId, tenantId))
      .orderBy(desc(financialEvents.createdAt))
      .limit(200);
    return { items };
  }

  /**
   * Ingest a financial event and optionally auto-post a journal.
   * Idempotent by (tenantId, idempotencyKey).
   */
  async ingestEvent(dto: IngestEventDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    return this.ingestEventInternal({
      tenantId,
      userId,
      dto,
    });
  }

  /** Called from other modules without re-reading principal (already in request). */
  async ingestEventInternal(args: {
    tenantId: string;
    userId?: string | null;
    dto: IngestEventDto;
  }) {
    const { tenantId, userId, dto } = args;
    const idempotencyKey =
      dto.idempotencyKey ??
      buildFinancialEventIdempotencyKey({
        eventType: dto.eventType,
        sourceModule: dto.sourceModule,
        sourceId: dto.sourceId,
      });

    const [existing] = await this.db
      .select()
      .from(financialEvents)
      .where(and(eq(financialEvents.tenantId, tenantId), eq(financialEvents.idempotencyKey, idempotencyKey)))
      .limit(1);
    if (existing) {
      if (existing.journalId) {
        return this.getJournal(existing.journalId);
      }
      return { event: existing, journal: null, idempotent: true };
    }

    const txnDate = dto.transactionDate ? new Date(dto.transactionDate) : new Date();
    const [event] = await this.db
      .insert(financialEvents)
      .values({
        tenantId,
        eventType: dto.eventType,
        sourceModule: dto.sourceModule,
        sourceId: dto.sourceId,
        idempotencyKey,
        transactionDate: txnDate,
        currencyCode: dto.currencyCode,
        amount: dto.amount,
        metadata: {
          ...(dto.metadata ?? {}),
          adjustment: dto.adjustment,
          tax: dto.tax,
          fee: dto.fee,
        },
        actorUserId: userId ?? null,
      })
      .returning();

    if (dto.autoPost === false) {
      return { event, journal: null, idempotent: false };
    }

    try {
      const journal = await this.processEventToJournal(tenantId, event!, userId ?? null);
      return { event, journal, idempotent: false };
    } catch (err) {
      const code = err instanceof Error ? err.message.split(':')[0]! : 'ACCOUNTING_FAILED';
      const message = err instanceof Error ? err.message : 'Accounting failed';
      await this.db
        .update(financialEvents)
        .set({
          processingStatus: 'FAILED',
          errorCode: code,
          errorMessage: message,
          processedAt: new Date(),
        })
        .where(eq(financialEvents.id, event!.id));
      if (code === 'ACCOUNTING_RULE_NOT_FOUND' || code === 'ACCOUNTING_PERIOD_CLOSED') {
        throw new AppError(code, message, 409);
      }
      throw err instanceof AppError ? err : new AppError(code, message, 400);
    }
  }

  private async processEventToJournal(
    tenantId: string,
    event: typeof financialEvents.$inferSelect,
    userId: string | null,
  ) {
    const periods = await this.db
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

    const rules = await this.db
      .select()
      .from(accountingRules)
      .where(
        and(eq(accountingRules.tenantId, tenantId), eq(accountingRules.eventType, event.eventType)),
      );
    if (!rules.length) throw new Error('ACCOUNTING_RULE_NOT_FOUND');

    let selectedVersion: typeof accountingRuleVersions.$inferSelect | null = null;
    let selectedRule: (typeof rules)[0] | null = null;
    const meta = (event.metadata ?? {}) as Record<string, unknown>;

    for (const rule of rules) {
      const versions = await this.db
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

    // Prefer first published version for event type when no match filters
    if (!selectedVersion) {
      for (const rule of rules) {
        const versions = await this.db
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

    const accounts = await this.db
      .select()
      .from(chartOfAccounts)
      .where(eq(chartOfAccounts.tenantId, tenantId));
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

    const journalNumber = await this.allocateJournalNumber(tenantId);
    const [journal] = await this.db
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
          ruleCode: selectedRule.code,
          ruleVersion: selectedVersion.versionNumber,
          periodCode: period.periodCode,
        },
        createdBy: userId,
        postedAt: new Date(),
        postedBy: userId,
      })
      .returning();

    await this.db.insert(journalLines).values(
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
      await this.db.insert(receivables).values({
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
      await this.db.insert(payables).values({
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

    await this.db
      .update(financialEvents)
      .set({
        processingStatus: 'PROCESSED',
        status: 'PROCESSED',
        journalId: journal!.id,
        processedAt: new Date(),
      })
      .where(eq(financialEvents.id, event.id));

    await this.audit.write({
      action: 'POST',
      resourceType: 'JOURNAL',
      resourceId: journal!.id,
      result: 'SUCCESS',
      metadata: { journalNumber, eventType: event.eventType },
    });

    return this.getJournal(journal!.id);
  }

  // ── Journals ──────────────────────────────────────────────

  async listJournals() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(journals)
      .where(eq(journals.tenantId, tenantId))
      .orderBy(desc(journals.createdAt))
      .limit(200);
    return { items };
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
      .where(eq(journals.id, id));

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
      const debit = Number(r.totalDebit);
      const credit = Number(r.totalCredit);
      return {
        accountId: r.accountId,
        accountCode: r.accountCode,
        accountName: nameById.get(r.accountId) ?? r.accountCode,
        openingBalance: '0.00',
        debit: debit.toFixed(2),
        credit: credit.toFixed(2),
        closingBalance: (debit - credit).toFixed(2),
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

    let debitSum = 0;
    let creditSum = 0;
    const items = rows.map((r) => {
      debitSum += Number(r.totalDebit);
      creditSum += Number(r.totalCredit);
      const debit = Number(r.totalDebit);
      const credit = Number(r.totalCredit);
      return {
        accountId: r.accountId,
        accountCode: r.accountCode,
        accountName: nameById.get(r.accountId) ?? r.accountCode,
        debit: debit.toFixed(2),
        credit: credit.toFixed(2),
        balance: (debit - credit).toFixed(2),
        currencyCode: r.currencyCode,
        totalDebit: r.totalDebit,
        totalCredit: r.totalCredit,
      };
    });

    return {
      items,
      totals: {
        debit: debitSum.toFixed(2),
        credit: creditSum.toFixed(2),
        balanced: Math.abs(debitSum - creditSum) < 0.000001,
      },
      totalDebit: debitSum.toFixed(2),
      totalCredit: creditSum.toFixed(2),
      balanced: Math.abs(debitSum - creditSum) < 0.000001,
      currencyCode: items[0]?.currencyCode ?? 'USD',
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

    let running = 0;
    const lines = rows.map((r) => {
      running += Number(r.debitAmount) - Number(r.creditAmount);
      return {
        date: r.journalDate,
        journalId: r.journalId,
        journalNumber: r.journalNumber,
        description: r.description,
        debit: r.debitAmount,
        credit: r.creditAmount,
        runningBalance: running.toFixed(2),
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
        .where(eq(journalNumberSequences.id, seq.id));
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
