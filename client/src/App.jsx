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
import RequireRole from './components/RequireRole.jsx';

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
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
