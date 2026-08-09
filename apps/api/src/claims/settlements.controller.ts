import { Body, Controller, Get, Param, Post } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  assessmentSchema,
  createPaymentSchema,
  createSettlementSchema,
  decideSettlementSchema,
  processPaymentSchema,
  recoverySchema,
  salvageSchema,
  type AssessmentDto,
  type CreatePaymentDto,
  type CreateSettlementDto,
  type DecideSettlementDto,
  type ProcessPaymentDto,
  type RecoveryDto,
  type SalvageDto,
} from './settlements.dto';
import { SettlementsService } from './settlements.service';

@Controller('claims/:claimId')
export class SettlementsController {
  constructor(private readonly settlements: SettlementsService) {}

  @Get('settlements')
  @RequirePermissions('SETTLEMENT:VIEW')
  list(@Param('claimId') claimId: string) {
    return this.settlements.listSettlements(claimId);
  }

  @Post('settlements')
  @RequirePermissions('SETTLEMENT:CREATE')
  create(
    @Param('claimId') claimId: string,
    @Body(new ZodValidationPipe(createSettlementSchema)) body: CreateSettlementDto,
  ) {
    return this.settlements.createSettlement(claimId, body);
  }

  @Get('settlements/:settlementId')
  @RequirePermissions('SETTLEMENT:VIEW')
  get(@Param('claimId') claimId: string, @Param('settlementId') settlementId: string) {
    return this.settlements.getSettlement(claimId, settlementId);
  }

  @Post('settlements/:settlementId/calculate')
  @RequirePermissions('SETTLEMENT:CALCULATE')
  calculate(
    @Param('claimId') claimId: string,
    @Param('settlementId') settlementId: string,
    @Body(new ZodValidationPipe(createSettlementSchema)) body: CreateSettlementDto,
  ) {
    return this.settlements.calculateSettlement(claimId, settlementId, body);
  }

  @Post('settlements/:settlementId/submit')
  @RequirePermissions('SETTLEMENT:SUBMIT')
  submit(@Param('claimId') claimId: string, @Param('settlementId') settlementId: string) {
    return this.settlements.submitSettlement(claimId, settlementId);
  }

  @Post('settlements/:settlementId/approve')
  @RequirePermissions('SETTLEMENT:APPROVE')
  approve(
    @Param('claimId') claimId: string,
    @Param('settlementId') settlementId: string,
    @Body(new ZodValidationPipe(decideSettlementSchema)) body: DecideSettlementDto,
  ) {
    return this.settlements.approveSettlement(claimId, settlementId, body);
  }

  @Post('settlements/:settlementId/reject')
  @RequirePermissions('SETTLEMENT:REJECT')
  reject(
    @Param('claimId') claimId: string,
    @Param('settlementId') settlementId: string,
    @Body(new ZodValidationPipe(decideSettlementSchema)) body: DecideSettlementDto,
  ) {
    return this.settlements.rejectSettlement(claimId, settlementId, body);
  }

  @Get('payments')
  @RequirePermissions('PAYMENT:VIEW')
  listPayments(@Param('claimId') claimId: string) {
    return this.settlements.listPayments(claimId);
  }

  @Post('payments')
  @RequirePermissions('PAYMENT:CREATE')
  createPayment(
    @Param('claimId') claimId: string,
    @Body(new ZodValidationPipe(createPaymentSchema)) body: CreatePaymentDto,
  ) {
    return this.settlements.createPayment(claimId, body);
  }

  @Get('payments/:paymentId')
  @RequirePermissions('PAYMENT:VIEW')
  getPayment(@Param('claimId') claimId: string, @Param('paymentId') paymentId: string) {
    return this.settlements.getPayment(claimId, paymentId);
  }

  @Post('payments/:paymentId/approve')
  @RequirePermissions('PAYMENT:APPROVE')
  approvePayment(@Param('claimId') claimId: string, @Param('paymentId') paymentId: string) {
    return this.settlements.approvePayment(claimId, paymentId);
  }

  @Post('payments/:paymentId/process')
  @RequirePermissions('PAYMENT:PROCESS')
  processPayment(
    @Param('claimId') claimId: string,
    @Param('paymentId') paymentId: string,
    @Body(new ZodValidationPipe(processPaymentSchema)) body: ProcessPaymentDto,
  ) {
    return this.settlements.processPayment(claimId, paymentId, body);
  }

  @Post('assessments')
  @RequirePermissions('SETTLEMENT:EDIT')
  assessment(
    @Param('claimId') claimId: string,
    @Body(new ZodValidationPipe(assessmentSchema)) body: AssessmentDto,
  ) {
    return this.settlements.recordAssessment(claimId, body);
  }

  @Post('recoveries')
  @RequirePermissions('SETTLEMENT:EDIT')
  recovery(
    @Param('claimId') claimId: string,
    @Body(new ZodValidationPipe(recoverySchema)) body: RecoveryDto,
  ) {
    return this.settlements.addRecovery(claimId, body);
  }

  @Post('salvage')
  @RequirePermissions('SETTLEMENT:EDIT')
  salvage(
    @Param('claimId') claimId: string,
    @Body(new ZodValidationPipe(salvageSchema)) body: SalvageDto,
  ) {
    return this.settlements.addSalvage(claimId, body);
  }

  @Get('closure-eligibility')
  @RequirePermissions('CLAIM:VIEW')
  closure(@Param('claimId') claimId: string) {
    return this.settlements.closureEligibility(claimId);
  }

  @Post('close')
  @RequirePermissions('CLAIM:EDIT')
  close(@Param('claimId') claimId: string) {
    return this.settlements.closeClaim(claimId);
  }
}
