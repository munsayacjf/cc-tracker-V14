import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from './components/layout/AppShell.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import CardsPage from './pages/CardsPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AddPurchasePage from './pages/AddPurchasePage.jsx';
import PaymentsPage from './pages/PaymentsPage.jsx';
import SyncFeedback from './components/layout/SyncFeedback.jsx';
import './theme.css';

export default function App() {
  const location = useLocation();
  const backgroundLocation = location.state?.backgroundLocation;
  return (
    <>
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/cards" element={<CardsPage />} />
          <Route path="/add" element={<AddPurchasePage />} />
          <Route path="/payments" element={<PaymentsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <SyncFeedback />
      {backgroundLocation && (
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/add" element={<AddPurchasePage />} />
          </Route>
        </Routes>
      )}
    </>
  );
}
