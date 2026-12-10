import { useCallback, useEffect, useState } from 'react';
import { api } from './api/endpoints';
import { setUnauthorizedHandler } from './api/client';
import Login from './Login';
import Register from './Register';
import ToastProvider from './components/ToastProvider';
import Workspace from './pages/Workspace';

export default function App() {
  const [user, setUser] = useState(null);
  const [seite, setSeite] = useState('login'); // 'login' oder 'register'
  const [booting, setBooting] = useState(() => Boolean(localStorage.getItem('token')));

  const ausloggen = useCallback(() => {
    localStorage.removeItem('token');
    setUser(null);
    setSeite('login');
  }, []);

  // Abgelaufene Sitzung (401) führt zurück zum Login
  useEffect(() => {
    setUnauthorizedHandler(ausloggen);
    return () => setUnauthorizedHandler(null);
  }, [ausloggen]);

  // Vorhandenen Token beim Laden der Seite wiederverwenden
  useEffect(() => {
    if (!booting) return;
    api.me()
      .then(setUser)
      .catch(() => {})
      .finally(() => setBooting(false));
  }, [booting]);

  if (booting) {
    return <div className="boot" role="status"><span className="spinner" aria-hidden="true" /> Sitzung wird geprüft …</div>;
  }

  if (!user) {
    if (seite === 'register') {
      return <Register onLogin={setUser} zumLogin={() => setSeite('login')} />;
    }
    return <Login onLogin={setUser} zumRegistrieren={() => setSeite('register')} />;
  }

  return (
    <ToastProvider>
      <Workspace user={user} onLogout={ausloggen} />
    </ToastProvider>
  );
}
