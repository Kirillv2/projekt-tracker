import { useState } from 'react';

const API = 'http://localhost:3000/api';

export default function Login({ onLogin, zumRegistrieren }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fehler, setFehler] = useState('');
  const [laedt, setLaedt] = useState(false);

  async function absenden(e) {
    e.preventDefault(); // Seite nicht neu laden
    setFehler('');
    setLaedt(true);
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFehler(data.error);
        return;
      }
      localStorage.setItem('token', data.token); // Token merken
      onLogin(data.user);
    } catch {
      setFehler('Der Server ist nicht erreichbar.');
    } finally {
      setLaedt(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={absenden}>
        <div className="brand"><span className="brand-mark">T</span> TaskFlow</div>
        <h1>Anmelden</h1>
        <p className="muted">Willkommen zurück. Melde dich an, um deine Projekte zu sehen.</p>
        <input type="email" placeholder="E-Mail" aria-label="E-Mail" value={email}
          onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" placeholder="Passwort" aria-label="Passwort" value={password}
          onChange={(e) => setPassword(e.target.value)} required />
        <button type="submit" className="btn btn-primary btn-block" disabled={laedt}>Einloggen</button>
        {fehler && <p className="form-error" role="alert">{fehler}</p>}
        <p className="auth-switch">
          Noch kein Konto?{' '}
          <button type="button" className="link" onClick={zumRegistrieren}>Registrieren</button>
        </p>
      </form>
    </div>
  );
}
