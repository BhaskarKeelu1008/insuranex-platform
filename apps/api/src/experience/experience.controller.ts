import { Body, Controller, Get, Param, Patch, Post, Query, UsePipes } from '@nestjs/common';
import { z } from 'zod';

import { Public, RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ExperienceService } from './experience.service';

const updateExperienceSchema = z.object({
  defaultLocale: z.string().min(2).optional(),
  timezone: z.string().min(1).optional(),
  supportedLocales: z.array(z.string().min(2)).optional(),
  currency: z
    .object({
      currencyCode: z.string(),
      symbol: z.string(),
      decimalPlaces: z.number().int().min(0).max(8),
      decimalSeparator: z.string(),
      thousandSeparator: z.string(),
      position: z.enum(['before', 'after']),
      roundingMode: z.enum(['half-up', 'half-even', 'floor', 'ceil']),
    })
    .optional(),
  numberFormat: z.record(z.string(), z.unknown()).optional(),
  dateFormat: z.record(z.string(), z.unknown()).optional(),
  theme: z.unknown().optional(),
  allowAcceptLanguage: z.boolean().optional(),
});

const upsertTranslationSchema = z.object({
  locale: z.string().min(2),
  key: z.string().min(1),
  value: z.string().min(1),
});

const setLocaleSchema = z.object({
  locale: z.string().min(2),
});

@Controller('experience')
export class ExperienceController {
  constructor(private readonly experience: ExperienceService) {}

  @Public()
  @Get('branding/:tenantCode')
  getPublicBranding(@Param('tenantCode') tenantCode: string) {
    return this.experience.getPublicBranding(tenantCode);
  }

  @Get()
  @RequirePermissions('EXPERIENCE:VIEW')
  getExperience() {
    return this.experience.getExperience();
  }

  @Get('locales')
  @RequirePermissions('EXPERIENCE:VIEW')
  getLocales() {
    return this.experience.getLocales();
  }

  @Get('translations')
  @RequirePermissions('EXPERIENCE:VIEW')
  getTranslations(@Query('locale') locale?: string) {
    return this.experience.getTranslations(locale);
  }

  @Get('theme')
  @RequirePermissions('EXPERIENCE:VIEW')
  getTheme() {
    return this.experience.getTheme();
  }

  @Get('currency')
  @RequirePermissions('EXPERIENCE:VIEW')
  getCurrency() {
    return this.experience.getCurrency();
  }

  @Patch()
  @RequirePermissions('EXPERIENCE:EDIT')
  @UsePipes(new ZodValidationPipe(updateExperienceSchema))
  update(@Body() body: z.infer<typeof updateExperienceSchema>) {
    return this.experience.updateExperience(body);
  }

  @Post('translations')
  @RequirePermissions('EXPERIENCE:EDIT')
  @UsePipes(new ZodValidationPipe(upsertTranslationSchema))
  upsertTranslation(@Body() body: z.infer<typeof upsertTranslationSchema>) {
    return this.experience.upsertTranslation(body);
  }

  @Post('locale')
  @RequirePermissions('EXPERIENCE:VIEW')
  @UsePipes(new ZodValidationPipe(setLocaleSchema))
  setLocale(@Body() body: z.infer<typeof setLocaleSchema>) {
    return this.experience.setUserLocale(body.locale);
  }
}
