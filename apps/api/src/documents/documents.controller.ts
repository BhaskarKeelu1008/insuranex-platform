import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createAssignmentSchema,
  createTemplateSchema,
  createTemplateVersionSchema,
  generateDocumentSchema,
  previewTemplateSchema,
  updateTemplateSchema,
  updateTemplateVersionSchema,
  type CreateAssignmentDto,
  type CreateTemplateDto,
  type CreateTemplateVersionDto,
  type GenerateDocumentDto,
  type PreviewTemplateDto,
  type UpdateTemplateDto,
  type UpdateTemplateVersionDto,
} from './documents.dto';
import { DocumentsService } from './documents.service';

@Controller()
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get('document-types')
  @RequirePermissions('DOCUMENT:VIEW')
  listTypes() {
    return this.documents.listDocumentTypes();
  }

  @Get('document-variables')
  @RequirePermissions('DOCUMENT:VIEW')
  listVariables(@Query('documentTypeCode') documentTypeCode?: string) {
    return this.documents.listVariables(documentTypeCode);
  }

  @Get('document-templates')
  @RequirePermissions('DOCUMENT:VIEW')
  listTemplates(@Query('documentTypeCode') documentTypeCode?: string) {
    return this.documents.listTemplates(documentTypeCode);
  }

  @Post('document-templates')
  @RequirePermissions('DOCUMENT:CREATE')
  createTemplate(@Body(new ZodValidationPipe(createTemplateSchema)) body: CreateTemplateDto) {
    return this.documents.createTemplate(body);
  }

  @Get('document-templates/:id')
  @RequirePermissions('DOCUMENT:VIEW')
  getTemplate(@Param('id') id: string) {
    return this.documents.getTemplate(id);
  }

  @Patch('document-templates/:id')
  @RequirePermissions('DOCUMENT:EDIT')
  updateTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTemplateSchema)) body: UpdateTemplateDto,
  ) {
    return this.documents.updateTemplate(id, body);
  }

  @Get('document-templates/:id/versions')
  @RequirePermissions('DOCUMENT:VIEW')
  async listVersions(@Param('id') id: string) {
    const data = await this.documents.getTemplate(id);
    return { items: data.versions };
  }

  @Post('document-templates/:id/versions')
  @RequirePermissions('DOCUMENT:EDIT')
  createVersion(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createTemplateVersionSchema)) body: CreateTemplateVersionDto,
  ) {
    return this.documents.createVersion(id, body);
  }

  @Patch('document-templates/:id/versions/:versionId')
  @RequirePermissions('DOCUMENT:EDIT')
  updateVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(updateTemplateVersionSchema)) body: UpdateTemplateVersionDto,
  ) {
    return this.documents.updateVersion(id, versionId, body);
  }

  @Post('document-templates/:id/versions/:versionId/validate')
  @RequirePermissions('DOCUMENT:VALIDATE')
  validate(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.documents.validateVersion(id, versionId);
  }

  @Post('document-templates/:id/versions/:versionId/submit')
  @RequirePermissions('DOCUMENT:SUBMIT')
  submit(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.documents.submitVersion(id, versionId);
  }

  @Post('document-templates/:id/versions/:versionId/approve')
  @RequirePermissions('DOCUMENT:APPROVE')
  approve(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.documents.approveVersion(id, versionId);
  }

  @Post('document-templates/:id/versions/:versionId/publish')
  @RequirePermissions('DOCUMENT:PUBLISH')
  publish(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.documents.publishVersion(id, versionId);
  }

  @Post('document-templates/:id/preview')
  @RequirePermissions('DOCUMENT:VIEW')
  previewTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(previewTemplateSchema)) body: PreviewTemplateDto,
  ) {
    return this.documents.preview(id, undefined, body);
  }

  @Post('document-templates/:id/versions/:versionId/preview')
  @RequirePermissions('DOCUMENT:VIEW')
  previewVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(previewTemplateSchema)) body: PreviewTemplateDto,
  ) {
    return this.documents.preview(id, versionId, body);
  }

  @Post('document-template-assignments')
  @RequirePermissions('DOCUMENT:EDIT')
  assign(@Body(new ZodValidationPipe(createAssignmentSchema)) body: CreateAssignmentDto) {
    return this.documents.createAssignment(body);
  }

  @Get('documents')
  @RequirePermissions('DOCUMENT:VIEW')
  listDocuments(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sourceType') sourceType?: string,
    @Query('sourceId') sourceId?: string,
    @Query('documentTypeCode') documentTypeCode?: string,
  ) {
    return this.documents.listDocuments({ page, pageSize, sourceType, sourceId, documentTypeCode });
  }

  @Get('documents/:id')
  @RequirePermissions('DOCUMENT:VIEW')
  getDocument(@Param('id') id: string) {
    return this.documents.getDocument(id);
  }

  @Get('documents/:id/download')
  @RequirePermissions('DOCUMENT:DOWNLOAD')
  async download(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const result = await this.documents.downloadDocument(id);
    res.set({
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${result.fileName}"`,
    });
    return new StreamableFile(result.bytes);
  }

  @Post('documents/generate')
  @RequirePermissions('DOCUMENT:GENERATE')
  generate(@Body(new ZodValidationPipe(generateDocumentSchema)) body: GenerateDocumentDto) {
    return this.documents.generate(body);
  }

  @Post('documents/:id/regenerate')
  @RequirePermissions('DOCUMENT:REGENERATE')
  regenerate(@Param('id') id: string, @Query('locale') locale?: string) {
    return this.documents.regenerate(id, locale);
  }
}
