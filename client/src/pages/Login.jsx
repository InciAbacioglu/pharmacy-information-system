import { useState } from 'react';
import { api } from '../api.js';
import { ErrorBox } from '../ui.jsx';

export default function Login({ onLogin, notice }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api('/login', { method: 'POST', body: { username, password } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit}>
        <span className="mark big" aria-hidden="true" />
        <h1>Pharmacy Information System</h1>
        <p className="muted">Log in with your own account</p>
        {notice && <div className="ok">{notice}</div>}
        <label>Username
          <input value={username} autoComplete="username" onChange={(e) => setUsername(e.target.value)} autoFocus />
        </label>
        <label>Password
          <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <ErrorBox text={error} />
        <button disabled={busy}>{busy ? 'Logging in...' : 'Log in'}</button>
      </form>
    </div>
  );
}
