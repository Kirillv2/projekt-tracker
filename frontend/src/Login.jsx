import { useState } from 'react';
 
const API = 'http://localhost:3000/api';
 
export default function Login({ onLogin, zumRegistrieren }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fehler, setFehler] = useState('');
 
  async function absenden(e) {
    e.preventDefault(); // Seite nicht neu laden
    setFehler('');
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
  }
 
  return (
    <form onSubmit={absenden}>
      <h1>Anmelden</h1>
      <input type="email" placeholder="E-Mail" value={email}
        onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Passwort" value={password}
        onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit">Einloggen</button>
      {fehler && <p style={{ color: 'red' }}>{fehler}</p>}
      <p>
        Noch kein Konto?{' '}
        <button type="button" onClick={zumRegistrieren}>Registrieren</button>
      </p>
    </form>
  );
}
 