import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  assignSchema,
  decideSchema,
  documentSchema,
  fnolSchema,
  noteSchema,
  reserveSchema,
  updateClaimSchema,
  type AssignDto,
  type DecideDto,
  type DocumentDto,
  type FnolDto,
  type NoteDto,
  type ReserveDto,
  type UpdateClaimDto,
} from './claims.dto';
import { ClaimsService } from './claims.service';

@Controller('claims')
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Get()
  @RequirePermissions('CLAIM:VIEW')
  list(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.claims.listClaims({ page, pageSize });
  }

  @Post('fnol')
  @RequirePermissions('CLAIM:CREATE')
  fnol(@Body(new ZodValidationPipe(fnolSchema)) body: FnolDto) {
    return this.claims.submitFnol(body);
  }

  @Post()
  @RequirePermissions('CLAIM:CREATE')
  create(@Body(new ZodValidationPipe(fnolSchema)) body: FnolDto) {
    return this.claims.submitFnol({ ...body, register: true });
  }

  @Get(':id')
  @RequirePermissions('CLAIM:VIEW')
  get(@Param('id') id: string) {
    return this.claims.getClaim(id);
  }

  @Patch(':id')
  @RequirePermissions('CLAIM:EDIT')
  update(@Param('id') id: string, @Body(new ZodValidationPipe(updateClaimSchema)) body: UpdateClaimDto) {
    return this.claims.updateClaim(id, body);
  }

  @Post(':id/coverage/verify')
  @RequirePermissions('CLAIM:VALIDATE')
  verify(@Param('id') id: string) {
    return this.claims.verifyCoverage(id);
  }

  @Get(':id/reserves')
  @RequirePermissions('CLAIM:RESERVE_VIEW')
  reserves(@Param('id') id: string) {
    return this.claims.listReserves(id);
  }

  @Post(':id/reserves')
  @RequirePermissions('CLAIM:RESERVE_EDIT')
  updateReserve(@Param('id') id: string, @Body(new ZodValidationPipe(reserveSchema)) body: ReserveDto) {
    return this.claims.updateReserve(id, body);
  }

  @Post(':id/assign')
  @RequirePermissions('CLAIM:ASSIGN')
  assign(@Param('id') id: string, @Body(new ZodValidationPipe(assignSchema)) body: AssignDto) {
    return this.claims.assign(id, body);
  }

  @Post(':id/notes')
  @RequirePermissions('CLAIM:EDIT')
  note(@Param('id') id: string, @Body(new ZodValidationPipe(noteSchema)) body: NoteDto) {
    return this.claims.addNote(id, body);
  }

  @Get(':id/documents')
  @RequirePermissions('CLAIM:DOCUMENT_VIEW')
  documents(@Param('id') id: string) {
    return this.claims.getClaim(id).then((d) => ({ items: d.documents }));
  }

  @Post(':id/documents')
  @RequirePermissions('CLAIM:DOCUMENT_UPLOAD')
  upload(@Param('id') id: string, @Body(new ZodValidationPipe(documentSchema)) body: DocumentDto) {
    return this.claims.uploadDocument(id, body);
  }

  @Get(':id/timeline')
  @RequirePermissions('CLAIM:VIEW')
  timeline(@Param('id') id: string) {
    return this.claims.timeline(id);
  }

  @Post(':id/approve')
  @RequirePermissions('CLAIM:APPROVE')
  approve(@Param('id') id: string, @Body(new ZodValidationPipe(decideSchema)) body: DecideDto) {
    return this.claims.approve(id, body);
  }

  @Post(':id/reject')
  @RequirePermissions('CLAIM:REJECT')
  reject(@Param('id') id: string, @Body(new ZodValidationPipe(decideSchema)) body: DecideDto) {
    return this.claims.reject(id, body);
  }

  @Post(':id/refer')
  @RequirePermissions('CLAIM:REFER')
  refer(@Param('id') id: string) {
    return this.claims.refer(id);
  }
}
