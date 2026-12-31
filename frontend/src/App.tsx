import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ConnectionBanner } from './ConnectionBanner';
import { useAuth } from './auth';
import { LoginPage, NicknamePage } from './pages/Login';
import { HomePage } from './pages/Home';
import { JoinPage } from './pages/Join';
import { TripPage } from './pages/Trip';
import { AddDishPage } from './pages/AddDish';
import { RedirectPage } from './pages/Redirect';
import { rememberReturnTo } from './returnTo';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, authError, refresh } = useAuth();
  const location = useLocation();
  const loc = location.pathname;
  const returnTo = `${location.pathname}${location.search}`;
  if (loading) {
    return (
      <div className="app-shell">
        <div className="spinner" />
      </div>
    );
  }
  if (!user && authError) {
    return (
      <div className="app-shell">
        <p className="error">{authError}</p>
        <button className="action-btn primary wide" type="button" onClick={() => void refresh()}>
          Retry
        </button>
      </div>
    );
  }
  if (!user) {
    rememberReturnTo(returnTo);
    return <Navigate to="/login" replace />;
  }
  if (user.needsNickname && loc !== '/nickname') {
    rememberReturnTo(returnTo);
    return <Navigate to="/nickname" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <>
      <ConnectionBanner />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/redirect" element={<RedirectPage />} />
        <Route
          path="/nickname"
          element={
            <RequireAuth>
              <NicknamePage />
            </RequireAuth>
          }
        />
        <Route
          path="/"
          element={
            <RequireAuth>
              <HomePage />
            </RequireAuth>
          }
        />
        <Route
          path="/join"
          element={
            <RequireAuth>
              <JoinPage />
            </RequireAuth>
          }
        />
        <Route
          path="/join/:code"
          element={
            <RequireAuth>
              <JoinPage />
            </RequireAuth>
          }
        />
        <Route
          path="/trip/:id"
          element={
            <RequireAuth>
              <TripPage />
            </RequireAuth>
          }
        />
        <Route
          path="/trip/:id/add"
          element={
            <RequireAuth>
              <AddDishPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
