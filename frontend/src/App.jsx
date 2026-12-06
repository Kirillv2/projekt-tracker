import { useState } from 'react';
import Login from './Login';
 
export default function App() {
  const [user, setUser] = useState(null);
 
  function ausloggen() {
    localStorage.removeItem('token');
    setUser(null);
  }
 
  if (!user) return <Login onLogin={setUser} />;
 
  return (
    <div>
      <p>Eingeloggt als {user.name}</p>
      <button onClick={ausloggen}>Ausloggen</button>
    </div>
  );
}
 