import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Dashboard from '../pages/Dashboard';
import Purchases from '../pages/Purchases';
import OnlineCreditSales from '../pages/OnlineCreditSales';
import Login from '../pages/Login';

const AUTH_TOKEN_KEY = 'cashier_auth_token';
const AUTH_USER_KEY = 'cashier_auth_user';

function RequireCashier({ children }) {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const userRaw = localStorage.getItem(AUTH_USER_KEY);

  if (!token || !userRaw) {
    return <Navigate to="/login" replace />;
  }

  try {
    const user = JSON.parse(userRaw);
    if (user?.role !== 'CASHIER') {
      return <Navigate to="/login" replace />;
    }
  } catch (error) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function PageLoadError() {
  return (
    <p role="alert">
      Could not load this page. <button onClick={() => window.location.reload()}>Reload</button>
    </p>
  );
}

function lazyPage(load) {
  return lazy(() => load().catch((error) => {
    console.error('Failed to load page', error);
    return { default: PageLoadError };
  }));
}

const cashierRoutes = [
  { path: '/', Page: Dashboard },
  { path: '/opening-cash', Page: lazyPage(() => import('../pages/OpeningCash')) },
  { path: '/cash-in', Page: lazyPage(() => import('../pages/CashIn')) },
  { path: '/cash-out', Page: lazyPage(() => import('../pages/CashOut')) },
  { path: '/purchases', Page: Purchases },
  { path: '/online-credit-sales', Page: OnlineCreditSales },
  { path: '/other-payments', Page: lazyPage(() => import('../pages/OtherPayments')) },
  { path: '/closing', Page: lazyPage(() => import('../pages/Closing')) },
  { path: '/reports', Page: lazyPage(() => import('../pages/Reports')) },
  { path: '/settings', Page: lazyPage(() => import('../pages/Settings')) },
];

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {cashierRoutes.map(({ path, Page }) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireCashier>
              <Suspense fallback={<p role="status">Loading…</p>}>
                <Page />
              </Suspense>
            </RequireCashier>
          }
        />
      ))}
      <Route
        path="/live-position"
        element={
          <RequireCashier>
            <Navigate to="/online-credit-sales" replace />
          </RequireCashier>
        }
      />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
