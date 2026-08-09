import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createTransactionSchema,
  decideSchema,
  updateTransactionSchema,
  type CreateTransactionDto,
  type DecideDto,
  type UpdateTransactionDto,
} from './transactions.dto';
import { PolicyTransactionsService } from './transactions.service';

@Controller('policies/:policyId/transactions')
export class PolicyTransactionsController {
  constructor(private readonly transactions: PolicyTransactionsService) {}

  @Get('types')
  @RequirePermissions('POLICY_TRANSACTION:VIEW')
  listTypes(@Param('policyId') policyId: string) {
    return this.transactions.listTypes(policyId);
  }

  @Get()
  @RequirePermissions('POLICY_TRANSACTION:VIEW')
  list(@Param('policyId') policyId: string) {
    return this.transactions.listTransactions(policyId);
  }

  @Get(':transactionId')
  @RequirePermissions('POLICY_TRANSACTION:VIEW')
  get(@Param('policyId') policyId: string, @Param('transactionId') transactionId: string) {
    return this.transactions.getTransaction(policyId, transactionId);
  }

  @Post()
  @RequirePermissions('POLICY_TRANSACTION:CREATE')
  create(
    @Param('policyId') policyId: string,
    @Body(new ZodValidationPipe(createTransactionSchema)) body: CreateTransactionDto,
  ) {
    return this.transactions.createTransaction(policyId, body);
  }

  @Patch(':transactionId')
  @RequirePermissions('POLICY_TRANSACTION:EDIT')
  update(
    @Param('policyId') policyId: string,
    @Param('transactionId') transactionId: string,
    @Body(new ZodValidationPipe(updateTransactionSchema)) body: UpdateTransactionDto,
  ) {
    return this.transactions.updateTransaction(policyId, transactionId, body);
  }

  @Post(':transactionId/validate')
  @RequirePermissions('POLICY_TRANSACTION:VALIDATE')
  validate(@Param('policyId') policyId: string, @Param('transactionId') transactionId: string) {
    return this.transactions.validateTransaction(policyId, transactionId);
  }

  @Post(':transactionId/submit')
  @RequirePermissions('POLICY_TRANSACTION:SUBMIT')
  submit(@Param('policyId') policyId: string, @Param('transactionId') transactionId: string) {
    return this.transactions.submitTransaction(policyId, transactionId);
  }

  @Post(':transactionId/approve')
  @RequirePermissions('POLICY_TRANSACTION:APPROVE')
  approve(
    @Param('policyId') policyId: string,
    @Param('transactionId') transactionId: string,
    @Body(new ZodValidationPipe(decideSchema)) body: DecideDto,
  ) {
    return this.transactions.approveTransaction(policyId, transactionId, body);
  }

  @Post(':transactionId/reject')
  @RequirePermissions('POLICY_TRANSACTION:APPROVE')
  reject(
    @Param('policyId') policyId: string,
    @Param('transactionId') transactionId: string,
    @Body(new ZodValidationPipe(decideSchema)) body: DecideDto,
  ) {
    return this.transactions.rejectTransaction(policyId, transactionId, body);
  }

  @Post(':transactionId/execute')
  @RequirePermissions('POLICY_TRANSACTION:EXECUTE')
  execute(@Param('policyId') policyId: string, @Param('transactionId') transactionId: string) {
    return this.transactions.executeTransaction(policyId, transactionId);
  }

  @Post(':transactionId/cancel')
  @RequirePermissions('POLICY_TRANSACTION:CANCEL')
  cancel(@Param('policyId') policyId: string, @Param('transactionId') transactionId: string) {
    return this.transactions.cancelTransaction(policyId, transactionId);
  }
}
