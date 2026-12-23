import { Link, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '@admin/components/AdminLayout/AdminLayout';
import { AdminProtectedRoute } from '@admin/components/AdminProtectedRoute/AdminProtectedRoute';
import { adminPath } from '@admin/config/adminRoutes';
import { AdminAccountsPage } from '@admin/pages/AdminAccountsPage/AdminAccountsPage';
import { AdminDashboardPage } from '@admin/pages/AdminDashboardPage/AdminDashboardPage';
import { AdminLoginPage } from '@admin/pages/AdminLoginPage/AdminLoginPage';
import { AdminLogsPage } from '@admin/pages/AdminLogsPage/AdminLogsPage';
import { AdminReportPage } from '@admin/pages/AdminReportPage/AdminReportPage';
import { AdminReportsPage } from '@admin/pages/AdminReportsPage/AdminReportsPage';
import { AdminSettingsPage } from '@admin/pages/AdminSettingsPage/AdminSettingsPage';
import { AdminStatisticsPage } from '@admin/pages/AdminStatisticsPage/AdminStatisticsPage';
import { AdminStreetLightDetailPage } from '@admin/pages/AdminStreetLightDetailPage/AdminStreetLightDetailPage';
import { AdminStreetLightFormPage } from '@admin/pages/AdminStreetLightFormPage/AdminStreetLightFormPage';
import { AdminStreetLightsPage } from '@admin/pages/AdminStreetLightsPage/AdminStreetLightsPage';
import styles from './App.module.css';

export default function AdminApp() {
  return (
    <Routes>
      <Route
        path="login"
        element={
          <div className={styles.loginFrame}>
            <AdminLoginPage />
          </div>
        }
      />
      <Route path="/" element={<AdminProtectedRoute />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="street-lights" element={<AdminStreetLightsPage />} />
          <Route path="street-lights/new" element={<AdminStreetLightFormPage />} />
          <Route path="street-lights/:id" element={<AdminStreetLightDetailPage />} />
          <Route path="street-lights/:id/edit" element={<AdminStreetLightFormPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="reports/:id" element={<AdminReportPage />} />
          <Route path="statistics" element={<AdminStatisticsPage />} />
          <Route path="logs" element={<AdminLogsPage />} />
          <Route path="accounts" element={<AdminAccountsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route
            path="*"
            element={
              <section>
                <h1>Stránka neexistuje</h1>
                <p>
                  <Link to={adminPath()}>Späť na prehľad</Link>
                </p>
              </section>
            }
          />
        </Route>
      </Route>
    </Routes>
  );
}
