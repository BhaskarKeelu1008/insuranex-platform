import { Body, Controller, Get, Param, Patch, Post, Query, UsePipes } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  approveDeclineSchema,
  createQuoteSchema,
  updateQuoteSchema,
  type ApproveDeclineDto,
  type CreateQuoteDto,
  type UpdateQuoteDto,
} from './quotes.dto';
import { QuotesService } from './quotes.service';

@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get()
  @RequirePermissions('QUOTE:VIEW')
  list(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.quotes.listQuotes({ page, pageSize });
  }

  @Get('runtime')
  @RequirePermissions('QUOTE:VIEW')
  runtime(@Query('productId') productId: string) {
    return this.quotes.getRuntime(productId);
  }

  @Get(':id')
  @RequirePermissions('QUOTE:VIEW')
  get(@Param('id') id: string) {
    return this.quotes.getQuote(id);
  }

  @Get(':id/versions')
  @RequirePermissions('QUOTE:VIEW')
  versions(@Param('id') id: string) {
    return this.quotes.listVersions(id);
  }

  @Post()
  @RequirePermissions('QUOTE:CREATE')
  @UsePipes(new ZodValidationPipe(createQuoteSchema))
  create(@Body() body: CreateQuoteDto) {
    return this.quotes.createQuote(body);
  }

  @Patch(':id')
  @RequirePermissions('QUOTE:EDIT')
  update(@Param('id') id: string, @Body(new ZodValidationPipe(updateQuoteSchema)) body: UpdateQuoteDto) {
    return this.quotes.updateQuote(id, body);
  }

  @Post(':id/validate')
  @RequirePermissions('QUOTE:VALIDATE')
  validate(@Param('id') id: string) {
    return this.quotes.validateQuote(id);
  }

  @Post(':id/calculate')
  @RequirePermissions('QUOTE:CALCULATE')
  calculate(@Param('id') id: string) {
    return this.quotes.calculateQuote(id);
  }

  @Post(':id/submit')
  @RequirePermissions('QUOTE:SUBMIT')
  submit(@Param('id') id: string) {
    return this.quotes.submitQuote(id);
  }

  @Post(':id/approve')
  @RequirePermissions('QUOTE:APPROVE')
  approve(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(approveDeclineSchema)) body: ApproveDeclineDto,
  ) {
    return this.quotes.approveQuote(id, body);
  }

  @Post(':id/decline')
  @RequirePermissions('QUOTE:DECLINE')
  decline(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(approveDeclineSchema)) body: ApproveDeclineDto,
  ) {
    return this.quotes.declineQuote(id, body);
  }
}
