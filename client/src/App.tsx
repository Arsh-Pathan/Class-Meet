import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { HomePage } from './pages/HomePage';
import { JoinMeetingPage } from './pages/JoinMeetingPage';
import { StandalonePythonLabPage } from './pages/StandalonePythonLabPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/lab" element={<StandalonePythonLabPage />} />
          <Route path="/m/:meetingId/lab" element={<StandalonePythonLabPage />} />
          <Route path="/m/:meetingId" element={<JoinMeetingPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
