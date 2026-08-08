import { Navigate, Outlet, Route, Routes } from 'react-router-dom';

import { AuthProvider, useAuth } from './auth/AuthContext';
import { ExperienceProvider } from './experience/ExperienceContext';
import { StudioLayout } from './layout/StudioLayout';
import { ConfigurationDetailPage } from './pages/ConfigurationDetailPage';
import { ConfigurationListPage } from './pages/ConfigurationListPage';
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
    return <div className="p-8 text-sm text-slate-500">Loading…</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return (
    <ExperienceProvider>
      <Outlet />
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
            <Route path="/" element={<Navigate to="/configuration/items" replace />} />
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
