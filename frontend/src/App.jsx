import { useState } from 'react';
import Login from './Login';
import Register from './Register';

export default function App() {
  const [user, setUser] = useState(null);
  const [seite, setSeite] = useState('login'); // 'login' oder 'register'

  function ausloggen() {
    localStorage.removeItem('token');
    setUser(null);
    setSeite('login');
  }

  if (!user) {
    if (seite === 'register') {
      return <Register onLogin={setUser} zumLogin={() => setSeite('login')} />;
    }
    return <Login onLogin={setUser} zumRegistrieren={() => setSeite('register')} />;
  }

  return (
    <div>
      <p>Eingeloggt als {user.name}</p>
      <button onClick={ausloggen}>Ausloggen</button>
    </div>
  );
}
