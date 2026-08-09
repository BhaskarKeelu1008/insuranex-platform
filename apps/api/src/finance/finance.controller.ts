import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createAccountSchema,
  createPeriodSchema,
  createRuleSchema,
  ingestEventSchema,
  reverseJournalSchema,
  updateAccountSchema,
  type CreateAccountDto,
  type CreatePeriodDto,
  type CreateRuleDto,
  type IngestEventDto,
  type ReverseJournalDto,
  type UpdateAccountDto,
} from './finance.dto';
import { FinanceService } from './finance.service';

@Controller('finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('accounts')
  @RequirePermissions('FINANCE:VIEW')
  listAccounts() {
    return this.finance.listAccounts();
  }

  @Post('accounts')
  @RequirePermissions('FINANCE:CREATE')
  createAccount(@Body(new ZodValidationPipe(createAccountSchema)) body: CreateAccountDto) {
    return this.finance.createAccount(body);
  }

  @Patch('accounts/:id')
  @RequirePermissions('FINANCE:EDIT')
  updateAccount(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAccountSchema)) body: UpdateAccountDto,
  ) {
    return this.finance.updateAccount(id, body);
  }

  @Get('periods')
  @RequirePermissions('FINANCE:VIEW')
  listPeriods() {
    return this.finance.listPeriods();
  }

  @Post('periods')
  @RequirePermissions('FINANCE:PERIOD_MANAGE')
  createPeriod(@Body(new ZodValidationPipe(createPeriodSchema)) body: CreatePeriodDto) {
    return this.finance.createPeriod(body);
  }

  @Post('periods/:id/close')
  @RequirePermissions('FINANCE:PERIOD_MANAGE')
  closePeriod(@Param('id') id: string) {
    return this.finance.closePeriod(id);
  }

  @Post('periods/:id/reopen')
  @RequirePermissions('FINANCE:PERIOD_MANAGE')
  reopenPeriod(@Param('id') id: string) {
    return this.finance.reopenPeriod(id);
  }

  @Get('accounting-rules')
  @RequirePermissions('FINANCE:VIEW')
  listRules() {
    return this.finance.listRules();
  }

  @Post('accounting-rules')
  @RequirePermissions('FINANCE:CREATE')
  createRule(@Body(new ZodValidationPipe(createRuleSchema)) body: CreateRuleDto) {
    return this.finance.createRule(body);
  }

  @Post('accounting-rules/:id/publish')
  @RequirePermissions('FINANCE:EDIT')
  publishRule(@Param('id') id: string) {
    return this.finance.publishRule(id);
  }

  @Get('events')
  @RequirePermissions('FINANCE:VIEW')
  listEvents(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.finance.listEvents({ page, pageSize });
  }

  @Get('outbox')
  @RequirePermissions('OUTBOX:VIEW')
  listOutbox(
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.finance.listOutboxEvents(status, { page, pageSize });
  }

  @Get('outbox/:id')
  @RequirePermissions('OUTBOX:VIEW')
  getOutbox(@Param('id') id: string) {
    return this.finance.getOutboxEvent(id);
  }

  @Post('outbox/:id/replay')
  @RequirePermissions('OUTBOX:REPLAY')
  replayOutbox(@Param('id') id: string) {
    return this.finance.replayOutboxEvent(id);
  }

  @Post('events')
  @RequirePermissions('FINANCE:CREATE')
  ingest(@Body(new ZodValidationPipe(ingestEventSchema)) body: IngestEventDto) {
    return this.finance.ingestEvent(body);
  }

  @Get('journals')
  @RequirePermissions('FINANCE:VIEW')
  listJournals(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.finance.listJournals({ page, pageSize });
  }

  @Get('journals/:id')
  @RequirePermissions('FINANCE:VIEW')
  getJournal(@Param('id') id: string) {
    return this.finance.getJournal(id);
  }

  @Post('journals/:id/post')
  @RequirePermissions('FINANCE:POST')
  postJournal(@Param('id') id: string) {
    return this.finance.postJournal(id);
  }

  @Post('journals/:id/reverse')
  @RequirePermissions('FINANCE:REVERSE')
  reverse(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reverseJournalSchema)) body: ReverseJournalDto,
  ) {
    return this.finance.reverseJournal(id, body);
  }

  @Get('general-ledger')
  @RequirePermissions('FINANCE:REPORT_VIEW')
  gl(@Query('accountId') accountId?: string, @Query('periodId') periodId?: string) {
    return this.finance.generalLedger({ accountId, periodId });
  }

  @Get('trial-balance')
  @RequirePermissions('FINANCE:REPORT_VIEW')
  trialBalance(@Query('periodId') periodId?: string) {
    return this.finance.trialBalance(periodId);
  }

  @Get('accounts/:id/statement')
  @RequirePermissions('FINANCE:REPORT_VIEW')
  statement(@Param('id') id: string) {
    return this.finance.accountStatement(id);
  }

  @Get('receivables')
  @RequirePermissions('FINANCE:VIEW')
  receivables() {
    return this.finance.listReceivables();
  }

  @Get('payables')
  @RequirePermissions('FINANCE:VIEW')
  payables() {
    return this.finance.listPayables();
  }

  @Get('dashboard')
  @RequirePermissions('FINANCE:REPORT_VIEW')
  dashboard() {
    return this.finance.dashboard();
  }
}
