import { Navigate, Route, Routes } from 'react-router-dom';
import { Page } from '@/components/Page';
import { PreferencesProvider, usePageTitle, usePreferences } from '@/i18n/Preferences';
import { InfoPage } from '@/pages/InfoPage/InfoPage';
import { MapPage } from '@/pages/MapPage/MapPage';
import { MyReportPage } from '@/pages/MyReportPage/MyReportPage';
import { ReportPage } from '@/pages/ReportPage/ReportPage';

function NotFoundPage() {
  const { messages } = usePreferences();
  usePageTitle(messages.notFound);
  return <Page title={messages.notFound} />;
}

export default function App() {
  return (
    <PreferencesProvider>
      <Routes>
        <Route index element={<Navigate to="/map" replace />} />
        <Route path="map" element={<MapPage />} />
        <Route path="report" element={<ReportPage />} />
        <Route path="moje" element={<MyReportPage />} />
        <Route path="info" element={<InfoPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </PreferencesProvider>
  );
}
