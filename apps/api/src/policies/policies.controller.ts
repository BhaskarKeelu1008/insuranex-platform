import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  generateDocumentSchema,
  issueFromQuoteSchema,
  type GenerateDocumentDto,
  type IssueFromQuoteDto,
} from './policies.dto';
import { PoliciesService } from './policies.service';

@Controller('policies')
export class PoliciesController {
  constructor(private readonly policies: PoliciesService) {}

  @Get()
  @RequirePermissions('POLICY:VIEW')
  list(
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('productId') productId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.policies.listPolicies({ q, status, productId, page, pageSize });
  }

  @Get(':id')
  @RequirePermissions('POLICY:VIEW')
  get(@Param('id') id: string) {
    return this.policies.getPolicy(id);
  }

  @Get(':id/risks')
  @RequirePermissions('POLICY:VIEW')
  risks(@Param('id') id: string) {
    return this.policies.listRisks(id);
  }

  @Get(':id/covers')
  @RequirePermissions('POLICY:VIEW')
  covers(@Param('id') id: string) {
    return this.policies.listCovers(id);
  }

  @Get(':id/documents')
  @RequirePermissions('POLICY:DOCUMENT_VIEW')
  documents(@Param('id') id: string) {
    return this.policies.listDocuments(id);
  }

  @Get(':id/documents/:documentId/content')
  @RequirePermissions('POLICY:DOCUMENT_VIEW')
  documentContent(@Param('id') id: string, @Param('documentId') documentId: string) {
    return this.policies.getDocumentContent(id, documentId);
  }

  @Post('from-quote/:quoteId')
  @RequirePermissions('POLICY:ISSUE')
  issueFromQuote(
    @Param('quoteId') quoteId: string,
    @Body(new ZodValidationPipe(issueFromQuoteSchema)) body: IssueFromQuoteDto,
  ) {
    return this.policies.issueFromQuote(quoteId, body);
  }

  @Post(':id/documents/generate')
  @RequirePermissions('POLICY:DOCUMENT_GENERATE')
  generate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(generateDocumentSchema)) body: GenerateDocumentDto,
  ) {
    return this.policies.generateDocument(id, body);
  }
}
