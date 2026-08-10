import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './auth/auth.guard';
import { PermissionsGuard } from './auth/permissions.guard';
import { AuthorizationModule } from './authorization/authorization.module';
import { GlobalExceptionFilter } from './common/global-exception.filter';
import { IdempotencyKeyMiddleware } from './common/idempotency-key.middleware';
import { RequestContextMiddleware } from './common/request-context.middleware';
import { RequestLoggingInterceptor } from './common/request-logging.interceptor';
import { SecurityHeadersMiddleware } from './common/security-headers.middleware';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { OperationsModule } from './operations/operations.module';
import { PermissionsModule } from './permissions/permissions.module';
import { RolesModule } from './roles/roles.module';
import { UsersModule } from './users/users.module';
import { ConfigurationModule } from './configuration/configuration.module';
import { ExperienceModule } from './experience/experience.module';
import { FormsModule } from './forms/forms.module';
import { InsuranceModule } from './insurance/insurance.module';
import { QuotesModule } from './quotes/quotes.module';
import { PoliciesModule } from './policies/policies.module';
import { ReinsuranceModule } from './reinsurance/reinsurance.module';
import { ClaimsModule } from './claims/claims.module';
import { FinanceModule } from './finance/finance.module';
import { DistributionModule } from './distribution/distribution.module';
import { CommissionModule } from './commission/commission.module';
import { DocumentsModule } from './documents/documents.module';
import { WorkflowsModule } from './workflows/workflows.module';
import { NotificationsModule } from './notifications/notifications.module';
import { TenantsModule } from './tenants/tenants.module';

@Module({
  imports: [
    DatabaseModule,
    AuditModule,
    AuthorizationModule,
    AuthModule,
    HealthModule,
    OperationsModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    ConfigurationModule,
    ExperienceModule,
    FormsModule,
    InsuranceModule,
    QuotesModule,
    PoliciesModule,
    ReinsuranceModule,
    ClaimsModule,
    FinanceModule,
    DistributionModule,
    CommissionModule,
    DocumentsModule,
    WorkflowsModule,
    NotificationsModule,
    TenantsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestContextMiddleware, SecurityHeadersMiddleware, IdempotencyKeyMiddleware)
      .forRoutes('*');
  }
}
