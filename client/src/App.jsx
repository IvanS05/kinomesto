// Маршруты клиентской части (одностраничное приложение).
import { BrowserRouter, Outlet, Route, Routes, Link } from 'react-router';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import Header from './components/Header.jsx';
import AfishaPage from './pages/AfishaPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import SessionPage from './pages/SessionPage.jsx';
import MyBookingsPage from './pages/MyBookingsPage.jsx';
import CashierPage from './pages/CashierPage.jsx';
import MoviesPage from './pages/admin/MoviesPage.jsx';
import HallsPage from './pages/admin/HallsPage.jsx';
import SessionsPage from './pages/admin/SessionsPage.jsx';
import BookingsPage from './pages/admin/BookingsPage.jsx';
import UsersPage from './pages/admin/UsersPage.jsx';
import RequireRole from './components/RequireRole.jsx';

const STAFF = ['cashier', 'admin'];
const ADMIN = ['admin'];

function Layout() {
  return (
    <>
      <Header />
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container">КиноМесто — бронирование мест в кинотеатре</div>
      </footer>
    </>
  );
}

function NotFoundPage() {
  return (
    <div className="container page">
      <h1 className="page-title page-title--xl">404</h1>
      <p className="page-lead">Страница не найдена.</p>
      <Link to="/" className="btn">На афишу</Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<AfishaPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="sessions/:id" element={<SessionPage />} />
              <Route
                path="my/bookings"
                element={<RequireRole roles={['client']}><MyBookingsPage /></RequireRole>}
              />
              <Route path="cashier" element={<RequireRole roles={STAFF}><CashierPage /></RequireRole>} />
              <Route path="admin/bookings" element={<RequireRole roles={STAFF}><BookingsPage /></RequireRole>} />
              <Route path="admin/movies" element={<RequireRole roles={ADMIN}><MoviesPage /></RequireRole>} />
              <Route path="admin/halls" element={<RequireRole roles={ADMIN}><HallsPage /></RequireRole>} />
              <Route path="admin/sessions" element={<RequireRole roles={ADMIN}><SessionsPage /></RequireRole>} />
              <Route path="admin/users" element={<RequireRole roles={ADMIN}><UsersPage /></RequireRole>} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
