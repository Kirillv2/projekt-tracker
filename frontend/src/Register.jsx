import { useState } from 'react';
 
const API = 'http://localhost:3000/api';
 
export default function Register({ onLogin, zumLogin }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fehler, setFehler] = useState('');
 
  async function absenden(e) {
    e.preventDefault(); // Seite nicht neu laden
    setFehler('');
 
    try {
    // 1. Konto anlegen
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFehler(data.error || 'Registrieren fehlgeschlagen');
      return;
    }
 
    // 2. Direkt einloggen, damit man nicht nochmal tippen muss
    const loginRes = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok) {
      setFehler(loginData.error);
      return;
    }
    localStorage.setItem('token', loginData.token);
    onLogin(loginData.user);
    } catch (err) {
      console.error(err);
      setFehler('Fehler: ' + err.message);
    }
  }
 
  return (
    <div className="auth-page">
    <form className="auth-card" onSubmit={absenden}>
      <div className="brand"><span className="brand-mark">T</span> TaskFlow</div>
      <h1>Registrieren</h1>
      <p className="muted">Lege ein Konto an und starte direkt mit deinem ersten Projekt.</p>
      <input type="text" placeholder="Name" aria-label="Name" value={name}
        onChange={(e) => setName(e.target.value)} required />
      <input type="email" placeholder="E-Mail" aria-label="E-Mail" value={email}
        onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Passwort" aria-label="Passwort" value={password}
        onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit" className="btn btn-primary btn-block">Konto anlegen</button>
      {fehler && <p className="form-error" role="alert">{fehler}</p>}
      <p className="auth-switch">
        Schon ein Konto?{' '}
        <button type="button" className="link" onClick={zumLogin}>Zum Login</button>
      </p>
    </form>
    </div>
  );
}
 