import { useEffect, useState } from 'react';
import { api } from '../api.js';

const empty = { name: '', surname: '', diploma_number: '', username: '', password: '' };

// US-23: head pharmacist adds pharmacist accounts and disables old ones
export default function Accounts({ user }) {
  const [list, setList] = useState([]);
  const [f, setF] = useState(empty);
  const [error, setError] = useState('');

  const load = () => api('/pharmacists').then(setList);
  useEffect(() => { load(); }, []);

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/pharmacists', { method: 'POST', body: f });
      setF(empty);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggle(p) {
    try {
      await api(`/pharmacists/${p.id}`, { method: 'PATCH', body: { active: !p.active } });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div>
      <div className="page-head"><h2>Pharmacist accounts</h2></div>
      <table>
        <thead><tr><th>Name</th><th>Diploma no.</th><th>Username</th><th>Role</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} className={p.active ? '' : 'disabled'}>
              <td>{p.name} {p.surname}</td>
              <td className="mono">{p.diploma_number}</td>
              <td>{p.username}</td>
              <td>{p.role === 'head' ? 'Head pharmacist' : 'Pharmacist'}</td>
              <td><span className={'tag' + (p.active ? ' green' : '')}>{p.active ? 'Active' : 'Disabled'}</span></td>
              <td className="r">
                {p.id !== user.id && (
                  <button className="secondary small" onClick={() => toggle(p)}>{p.active ? 'Disable' : 'Enable'}</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <form className="card form" onSubmit={add}>
        <h3>Add pharmacist</h3>
        <div className="grid3">
          <label>Name<input value={f.name} onChange={set('name')} /></label>
          <label>Surname<input value={f.surname} onChange={set('surname')} /></label>
          <label>Diploma number<input value={f.diploma_number} onChange={set('diploma_number')} /></label>
          <label>Username<input value={f.username} onChange={set('username')} /></label>
          <label>First password<input type="password" value={f.password} onChange={set('password')} /></label>
        </div>
        {error && <div className="error">{error}</div>}
        <button>Add account</button>
      </form>
    </div>
  );
}
