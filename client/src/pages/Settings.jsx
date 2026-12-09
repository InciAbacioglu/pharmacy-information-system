import { useEffect, useState } from 'react';
import { api } from '../api.js';

// US-13: days before expiry when a batch stops counting as usable
export default function Settings({ user }) {
  const [days, setDays] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const isHead = user.role === 'head';

  useEffect(() => { api('/settings').then((s) => setDays(s.close_to_expiry_days)); }, []);

  async function save(e) {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      const s = await api('/settings', { method: 'PUT', body: { close_to_expiry_days: Number(days) } });
      setDays(s.close_to_expiry_days);
      setMsg('Saved. Usable stock is calculated with the new value from now on.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h2>Settings</h2>
      <form className="card form narrow" onSubmit={save}>
        <label>A batch is close to expiry when it expires in the next
          <div className="row">
            <input type="number" min="0" max="365" value={days} disabled={!isHead}
              onChange={(e) => setDays(e.target.value)} style={{ width: 90 }} />
            <span>days</span>
          </div>
        </label>
        {!isHead && <p className="muted small">Only the head pharmacist can change this.</p>}
        {error && <div className="error">{error}</div>}
        {msg && <div className="ok">{msg}</div>}
        {isHead && <button>Save</button>}
      </form>
    </div>
  );
}
