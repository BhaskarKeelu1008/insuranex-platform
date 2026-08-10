import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Skeleton, ToastProvider } from '@insuranex/ui';

import { AuthProvider, useAuth } from './auth/AuthContext';
import { ExperienceProvider } from './experience/ExperienceContext';
import { StudioLayout } from './layout/StudioLayout';
import { ConfigurationDetailPage } from './pages/ConfigurationDetailPage';
import { ConfigurationListPage } from './pages/ConfigurationListPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExperiencePage } from './pages/ExperiencePage';
import { FieldLibraryPage } from './pages/FieldLibraryPage';
import { FormDetailPage } from './pages/FormDetailPage';
import { FormsListPage } from './pages/FormsListPage';
import { CoversPage } from './pages/insurance/CoversPage';
import { LobsPage } from './pages/insurance/LobsPage';
import { ProductBuilderPage } from './pages/insurance/ProductBuilderPage';
import { ProductDetailPage } from './pages/insurance/ProductDetailPage';
import { ProductsListPage } from './pages/insurance/ProductsListPage';
import { RisksPage } from './pages/insurance/RisksPage';
import { TemplatesPage } from './pages/insurance/TemplatesPage';
import { QuoteNewPage } from './pages/quotes/QuoteNewPage';
import { QuotesListPage } from './pages/quotes/QuotesListPage';
import { QuoteWorkspacePage } from './pages/quotes/QuoteWorkspacePage';
import { PoliciesListPage } from './pages/policies/PoliciesListPage';
import { PolicyDetailPage } from './pages/policies/PolicyDetailPage';
import { PolicyTransactionDetailPage } from './pages/policies/PolicyTransactionDetailPage';
import { PolicyTransactionNewPage } from './pages/policies/PolicyTransactionNewPage';
import { PolicyTransactionsPage } from './pages/policies/PolicyTransactionsPage';
import { PolicyReinsurancePage } from './pages/reinsurance/PolicyReinsurancePage';
import { ReinsuranceBrokersPage, ReinsuranceReinsurersPage } from './pages/reinsurance/ReinsuranceMastersPage';
import { ReinsuranceProgramsPage } from './pages/reinsurance/ReinsuranceProgramsPage';
import {
  ReinsuranceTreatiesPage,
  ReinsuranceTreatyDetailPage,
} from './pages/reinsurance/ReinsuranceTreatiesPage';
import { ClaimsListPage } from './pages/claims/ClaimsListPage';
import { ClaimFnolPage } from './pages/claims/ClaimFnolPage';
import { ClaimDetailPage } from './pages/claims/ClaimDetailPage';
import {
  AccountStatementPage,
  AccountingPeriodsPage,
  AccountingRulesPage,
  ChartOfAccountsPage,
  FinanceDashboardPage,
  FinancialEventsPage,
  GeneralLedgerPage,
  JournalDetailPage,
  JournalsListPage,
  PayablesPage,
  ReceivablesPage,
  TrialBalancePage,
} from './pages/finance/FinancePages';
import {
  ChannelsPage,
  CommissionPayablesPage,
  CommissionRulesPage,
  CommissionStatementsPage,
  CommissionTransactionsPage,
  ProducerDetailPage,
  ProducersListPage,
} from './pages/distribution/DistributionPages';
import {
  DocumentTemplateDetailPage,
  DocumentTemplatesListPage,
  DocumentTypesPage,
  GeneratedDocumentsPage,
  VariablesPage,
} from './pages/documents/DocumentsPages';
import {
  WorkflowDashboardPage,
  WorkflowDefinitionDetailPage,
  WorkflowDefinitionsPage,
  WorkflowInstanceDetailPage,
  WorkflowInstancesPage,
  WorkflowTasksPage,
} from './pages/workflows/WorkflowPages';
import {
  NotificationCenterPage,
  NotificationDashboardPage,
  NotificationDefinitionDetailPage,
  NotificationDefinitionsPage,
  NotificationDeliveriesPage,
  NotificationDeliveryDetailPage,
  NotificationPreferencesPage,
  NotificationTemplateDetailPage,
  NotificationTemplatesPage,
} from './pages/notifications/NotificationsPages';
import {
  CurrentTenantOnboardingPage,
  CurrentTenantReadinessPage,
  PlatformTenantsDashboardPage,
  TenantCreatePage,
  TenantDetailPage,
  TenantInvitationsPage,
  TenantOnboardingPage,
  TenantReadinessPage,
  TenantsListPage,
} from './pages/tenants/TenantsPages';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { LoginPage } from './pages/LoginPage';
import { OperationsStatusPage } from './pages/operations/OperationsStatusPage';
import { PermissionsPage } from './pages/PermissionsPage';
import { RolesPage } from './pages/RolesPage';
import { UsersPage } from './pages/UsersPage';

function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ padding: '2rem', maxWidth: 480 }}>
        <Skeleton height={24} width="40%" />
        <div style={{ height: 12 }} />
        <Skeleton height={120} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return (
    <ExperienceProvider>
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    </ExperienceProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<StudioLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/configuration/items" element={<ConfigurationListPage />} />
            <Route path="/configuration/items/:id" element={<ConfigurationDetailPage />} />
            <Route path="/configuration/fields" element={<FieldLibraryPage />} />
            <Route path="/forms" element={<FormsListPage />} />
            <Route path="/forms/:id" element={<FormDetailPage />} />
            <Route path="/insurance/lobs" element={<LobsPage />} />
            <Route path="/insurance/products" element={<ProductsListPage />} />
            <Route path="/insurance/products/new" element={<ProductBuilderPage />} />
            <Route path="/insurance/products/:id" element={<ProductDetailPage />} />
            <Route path="/insurance/covers" element={<CoversPage />} />
            <Route path="/insurance/risks" element={<RisksPage />} />
            <Route path="/insurance/templates" element={<TemplatesPage />} />
            <Route path="/quotes" element={<QuotesListPage />} />
            <Route path="/quotes/new" element={<QuoteNewPage />} />
            <Route path="/quotes/:id" element={<QuoteWorkspacePage />} />
            <Route path="/policies" element={<PoliciesListPage />} />
            <Route path="/policies/:id" element={<PolicyDetailPage />} />
            <Route path="/policies/:id/transactions" element={<PolicyTransactionsPage />} />
            <Route path="/policies/:id/transactions/new" element={<PolicyTransactionNewPage />} />
            <Route
              path="/policies/:id/transactions/:transactionId"
              element={<PolicyTransactionDetailPage />}
            />
            <Route path="/reinsurance/programs" element={<ReinsuranceProgramsPage />} />
            <Route path="/reinsurance/treaties" element={<ReinsuranceTreatiesPage />} />
            <Route path="/reinsurance/treaties/:id" element={<ReinsuranceTreatyDetailPage />} />
            <Route path="/reinsurance/reinsurers" element={<ReinsuranceReinsurersPage />} />
            <Route path="/reinsurance/brokers" element={<ReinsuranceBrokersPage />} />
            <Route path="/policies/:id/reinsurance" element={<PolicyReinsurancePage />} />
            <Route path="/claims" element={<ClaimsListPage />} />
            <Route path="/claims/new" element={<ClaimFnolPage />} />
            <Route path="/claims/:id" element={<ClaimDetailPage />} />
            <Route path="/finance/dashboard" element={<FinanceDashboardPage />} />
            <Route path="/finance/accounts" element={<ChartOfAccountsPage />} />
            <Route path="/finance/periods" element={<AccountingPeriodsPage />} />
            <Route path="/finance/accounting-rules" element={<AccountingRulesPage />} />
            <Route path="/finance/events" element={<FinancialEventsPage />} />
            <Route path="/finance/journals" element={<JournalsListPage />} />
            <Route path="/finance/journals/:id" element={<JournalDetailPage />} />
            <Route path="/finance/general-ledger" element={<GeneralLedgerPage />} />
            <Route path="/finance/trial-balance" element={<TrialBalancePage />} />
            <Route path="/finance/accounts/:id/statement" element={<AccountStatementPage />} />
            <Route path="/finance/receivables" element={<ReceivablesPage />} />
            <Route path="/finance/payables" element={<PayablesPage />} />
            <Route path="/distribution/channels" element={<ChannelsPage />} />
            <Route path="/distribution/producers" element={<ProducersListPage />} />
            <Route path="/distribution/producers/:id" element={<ProducerDetailPage />} />
            <Route path="/commission/rules" element={<CommissionRulesPage />} />
            <Route path="/commission/transactions" element={<CommissionTransactionsPage />} />
            <Route path="/commission/statements" element={<CommissionStatementsPage />} />
            <Route path="/commission/payables" element={<CommissionPayablesPage />} />
            <Route path="/documents/types" element={<DocumentTypesPage />} />
            <Route path="/documents/templates" element={<DocumentTemplatesListPage />} />
            <Route path="/documents/templates/:id" element={<DocumentTemplateDetailPage />} />
            <Route path="/documents/generated" element={<GeneratedDocumentsPage />} />
            <Route path="/documents/variables" element={<VariablesPage />} />
            <Route path="/workflows" element={<WorkflowDashboardPage />} />
            <Route path="/workflows/definitions" element={<WorkflowDefinitionsPage />} />
            <Route path="/workflows/definitions/:id" element={<WorkflowDefinitionDetailPage />} />
            <Route path="/workflows/tasks" element={<WorkflowTasksPage />} />
            <Route path="/workflows/instances" element={<WorkflowInstancesPage />} />
            <Route path="/workflows/instances/:id" element={<WorkflowInstanceDetailPage />} />
            <Route path="/notifications" element={<NotificationDashboardPage />} />
            <Route path="/notifications/definitions" element={<NotificationDefinitionsPage />} />
            <Route path="/notifications/definitions/:id" element={<NotificationDefinitionDetailPage />} />
            <Route path="/notifications/templates" element={<NotificationTemplatesPage />} />
            <Route path="/notifications/templates/:id" element={<NotificationTemplateDetailPage />} />
            <Route path="/notifications/deliveries" element={<NotificationDeliveriesPage />} />
            <Route path="/notifications/deliveries/:id" element={<NotificationDeliveryDetailPage />} />
            <Route path="/notifications/center" element={<NotificationCenterPage />} />
            <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
            <Route path="/platform/tenants" element={<PlatformTenantsDashboardPage />} />
            <Route path="/platform/tenants/list" element={<TenantsListPage />} />
            <Route path="/platform/tenants/new" element={<TenantCreatePage />} />
            <Route path="/platform/tenants/:id" element={<TenantDetailPage />} />
            <Route path="/platform/tenants/:id/onboarding" element={<TenantOnboardingPage />} />
            <Route path="/platform/tenants/:id/readiness" element={<TenantReadinessPage />} />
            <Route path="/platform/tenants/:id/invitations" element={<TenantInvitationsPage />} />
            <Route path="/tenants/onboarding" element={<CurrentTenantOnboardingPage />} />
            <Route path="/tenants/readiness" element={<CurrentTenantReadinessPage />} />
            <Route path="/operations/status" element={<OperationsStatusPage />} />
            <Route path="/experience" element={<ExperiencePage />} />
            <Route path="/security/users" element={<UsersPage />} />
            <Route path="/security/roles" element={<RolesPage />} />
            <Route path="/security/permissions" element={<PermissionsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
