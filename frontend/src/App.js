import React, { useState } from 'react';
import Dashboard from './components/Dashboard'; 
import AdminPanel from './components/AdminPanel';
import './App.css';

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [adminCode, setAdminCode] = useState('');
  const [error, setError] = useState('');

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/auth/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, action: isRegistering ? 'register' : 'login', admin_code: isRegistering ? adminCode : '' })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.message) alert(data.message);
        setUser(data.user);
      } else {
        setError(data.error);
      }
    } catch (err) { setError("Помилка сервера."); }
  };

  if (!user) {
    return (
      <div className="auth-container">
        <h2 style={{marginBottom: '20px'}}>{isRegistering ? 'Реєстрація' : 'Вхід в систему'}</h2>
        <form onSubmit={handleAuth}>
          <input className="auth-input" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
          <input className="auth-input" type="password" placeholder="Пароль" value={password} onChange={e => setPassword(e.target.value)} />
          {isRegistering && (
              <input className="auth-input" type="password" placeholder="Код адміністратора (необов'язково)" value={adminCode} onChange={e => setAdminCode(e.target.value)} />
          )}
          <button type="submit" className="btn-primary" style={{width: '100%'}}>
            {isRegistering ? 'Зареєструватися' : 'Увійти'}
          </button>
        </form>
        {error && <p style={{color: 'var(--danger)', marginTop: '10px'}}>{error}</p>}
        <p onClick={() => setIsRegistering(!isRegistering)} style={{color: 'var(--primary)', cursor: 'pointer', marginTop: '20px', textDecoration: 'underline'}}>
          {isRegistering ? 'Вже є акаунт? Увійти' : 'Немає акаунту? Зареєструватися'}
        </p>
      </div>
    );
  }

  return (
    <div className="App">
        {user.is_superuser && (
            <div style={{background: '#111827', padding: '10px 20px', textAlign: 'right', color: 'white'}}>
                <span style={{marginRight: '15px'}}>Режим Адміністратора</span>
                {view === 'dashboard' ? (
                    <button className="btn-warning btn-sm" onClick={() => setView('admin')}>Панель керування</button>
                ) : (
                    <button className="btn-primary btn-sm" onClick={() => setView('dashboard')}>До моїх задач</button>
                )}
            </div>
        )}

        {view === 'dashboard' ? (
            <Dashboard user={user} onLogout={() => setUser(null)} />
        ) : (
            <AdminPanel user={user} onBack={() => setView('dashboard')} />
        )}
    </div>
  );
}

export default App;