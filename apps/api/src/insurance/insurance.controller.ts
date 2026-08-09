import { Body, Controller, Get, Param, Patch, Post, UsePipes } from '@nestjs/common';
import type { ConfigStatus } from '@insuranex/product-engine';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  cloneTemplateSchema,
  createCoverAssignmentSchema,
  createCoverSchema,
  createFieldAssignmentSchema,
  createLobSchema,
  createProductRiskSchema,
  createProductSchema,
  createRiskTypeSchema,
  createSubClassSchema,
  createTemplateSchema,
  lifecycleTransitionSchema,
  updateCoverSchema,
  updateLobSchema,
  updateProductSchema,
  updateRiskTypeSchema,
  type CloneTemplateDto,
  type CreateCoverAssignmentDto,
  type CreateCoverDto,
  type CreateFieldAssignmentDto,
  type CreateLobDto,
  type CreateProductDto,
  type CreateProductRiskDto,
  type CreateRiskTypeDto,
  type CreateSubClassDto,
  type CreateTemplateDto,
  type LifecycleTransitionDto,
  type UpdateCoverDto,
  type UpdateLobDto,
  type UpdateProductDto,
  type UpdateRiskTypeDto,
} from './insurance.dto';
import { InsuranceService } from './insurance.service';

@Controller('insurance')
export class InsuranceController {
  constructor(private readonly insurance: InsuranceService) {}

  // ─── LOBs ─────────────────────────────────────────────────────────────────

  @Get('lobs')
  @RequirePermissions('INSURANCE_LOB:VIEW')
  listLobs() {
    return this.insurance.listLobs();
  }

  @Get('lobs/:id')
  @RequirePermissions('INSURANCE_LOB:VIEW')
  getLob(@Param('id') id: string) {
    return this.insurance.getLob(id);
  }

  @Post('lobs')
  @RequirePermissions('INSURANCE_LOB:CREATE')
  @UsePipes(new ZodValidationPipe(createLobSchema))
  createLob(@Body() body: CreateLobDto) {
    return this.insurance.createLob(body);
  }

  @Patch('lobs/:id')
  @RequirePermissions('INSURANCE_LOB:EDIT')
  updateLob(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateLobSchema)) body: UpdateLobDto,
  ) {
    return this.insurance.updateLob(id, body);
  }

  // ─── Covers ───────────────────────────────────────────────────────────────

  @Get('covers')
  @RequirePermissions('INSURANCE_COVER:VIEW')
  listCovers() {
    return this.insurance.listCovers();
  }

  @Get('covers/:id')
  @RequirePermissions('INSURANCE_COVER:VIEW')
  getCover(@Param('id') id: string) {
    return this.insurance.getCover(id);
  }

  @Post('covers')
  @RequirePermissions('INSURANCE_COVER:CREATE')
  @UsePipes(new ZodValidationPipe(createCoverSchema))
  createCover(@Body() body: CreateCoverDto) {
    return this.insurance.createCover(body);
  }

  @Patch('covers/:id')
  @RequirePermissions('INSURANCE_COVER:EDIT')
  updateCover(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCoverSchema)) body: UpdateCoverDto,
  ) {
    return this.insurance.updateCover(id, body);
  }

  // ─── Risk types ───────────────────────────────────────────────────────────

  @Get('risk-types')
  @RequirePermissions('INSURANCE_RISK:VIEW')
  listRiskTypes() {
    return this.insurance.listRiskTypes();
  }

  @Get('risk-types/:id')
  @RequirePermissions('INSURANCE_RISK:VIEW')
  getRiskType(@Param('id') id: string) {
    return this.insurance.getRiskType(id);
  }

  @Post('risk-types')
  @RequirePermissions('INSURANCE_RISK:CREATE')
  @UsePipes(new ZodValidationPipe(createRiskTypeSchema))
  createRiskType(@Body() body: CreateRiskTypeDto) {
    return this.insurance.createRiskType(body);
  }

  @Patch('risk-types/:id')
  @RequirePermissions('INSURANCE_RISK:EDIT')
  updateRiskType(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateRiskTypeSchema)) body: UpdateRiskTypeDto,
  ) {
    return this.insurance.updateRiskType(id, body);
  }

  // ─── Products ─────────────────────────────────────────────────────────────

  @Get('products')
  @RequirePermissions('INSURANCE_PRODUCT:VIEW')
  listProducts() {
    return this.insurance.listProducts();
  }

  @Get('products/:id')
  @RequirePermissions('INSURANCE_PRODUCT:VIEW')
  getProduct(@Param('id') id: string) {
    return this.insurance.getProduct(id);
  }

  @Post('products')
  @RequirePermissions('INSURANCE_PRODUCT:CREATE')
  @UsePipes(new ZodValidationPipe(createProductSchema))
  createProduct(@Body() body: CreateProductDto) {
    return this.insurance.createProduct(body);
  }

  @Patch('products/:id')
  @RequirePermissions('INSURANCE_PRODUCT:EDIT')
  updateProduct(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateProductSchema)) body: UpdateProductDto,
  ) {
    return this.insurance.updateProduct(id, body);
  }

  @Get('products/:id/versions')
  @RequirePermissions('INSURANCE_PRODUCT:VIEW')
  listVersions(@Param('id') id: string) {
    return this.insurance.listVersions(id);
  }

  @Post('products/:id/versions')
  @RequirePermissions('INSURANCE_PRODUCT:CREATE', 'INSURANCE_PRODUCT:EDIT')
  createVersion(@Param('id') id: string) {
    return this.insurance.createVersion(id);
  }

  @Post('products/:id/versions/:versionId/transition')
  @RequirePermissions(
    'INSURANCE_PRODUCT:VALIDATE',
    'INSURANCE_PRODUCT:SUBMIT',
    'INSURANCE_PRODUCT:APPROVE',
    'INSURANCE_PRODUCT:PUBLISH',
    'INSURANCE_PRODUCT:RETIRE',
    'INSURANCE_PRODUCT:EDIT',
  )
  transitionVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(lifecycleTransitionSchema)) body: LifecycleTransitionDto,
  ) {
    return this.insurance.transitionVersion(id, versionId, body.toStatus as ConfigStatus);
  }

  @Post('products/:id/sub-classes')
  @RequirePermissions('INSURANCE_PRODUCT:EDIT')
  createSubClass(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createSubClassSchema)) body: CreateSubClassDto,
  ) {
    return this.insurance.createSubClass(id, body);
  }

  @Post('products/:id/cover-assignments')
  @RequirePermissions('INSURANCE_PRODUCT:EDIT')
  createCoverAssignment(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createCoverAssignmentSchema)) body: CreateCoverAssignmentDto,
  ) {
    return this.insurance.createCoverAssignment(id, body);
  }

  @Post('products/:id/risks')
  @RequirePermissions('INSURANCE_PRODUCT:EDIT')
  createProductRisk(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createProductRiskSchema)) body: CreateProductRiskDto,
  ) {
    return this.insurance.createProductRisk(id, body);
  }

  @Post('products/:id/field-assignments')
  @RequirePermissions('INSURANCE_PRODUCT:EDIT')
  createFieldAssignment(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createFieldAssignmentSchema)) body: CreateFieldAssignmentDto,
  ) {
    return this.insurance.createFieldAssignment(id, body);
  }

  // ─── Templates ────────────────────────────────────────────────────────────

  @Get('templates')
  @RequirePermissions('INSURANCE_TEMPLATE:VIEW')
  listTemplates() {
    return this.insurance.listTemplates();
  }

  @Post('templates')
  @RequirePermissions('INSURANCE_TEMPLATE:CREATE')
  @UsePipes(new ZodValidationPipe(createTemplateSchema))
  createTemplate(@Body() body: CreateTemplateDto) {
    return this.insurance.createTemplate(body);
  }

  @Post('templates/:id/clone')
  @RequirePermissions('INSURANCE_TEMPLATE:CLONE')
  cloneTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cloneTemplateSchema)) body: CloneTemplateDto,
  ) {
    return this.insurance.cloneTemplate(id, body);
  }
}
