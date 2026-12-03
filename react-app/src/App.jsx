import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import './theme.css';

export default function App() {
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<AppShell />}>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/analytics" element={<Placeholder title="Analytics" />} />
      <Route path="/cards" element={<Placeholder title="Cards" />} />
      <Route path="/profile" element={<Placeholder title="Profile" />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
function Placeholder({ title }) {
  return <section className="surface-card rounded-[26px] p-6"><h1 className="text-xl font-semibold">{title}</h1><p className="mt-2 text-sm text-muted">This feature will be migrated from V14 with its existing behavior.</p></section>;
}