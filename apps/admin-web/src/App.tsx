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
import { LoginPage } from './pages/LoginPage';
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
        <Route element={<ProtectedRoute />}>
          <Route element={<StudioLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/configuration/items" element={<ConfigurationListPage />} />
            <Route path="/configuration/items/:id" element={<ConfigurationDetailPage />} />
            <Route path="/configuration/fields" element={<FieldLibraryPage />} />
            <Route path="/forms" element={<FormsListPage />} />
            <Route path="/forms/:id" element={<FormDetailPage />} />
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
