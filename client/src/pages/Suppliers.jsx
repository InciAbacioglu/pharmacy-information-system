import { useEffect, useState } from 'react';
import { api } from '../api.js';

const empty = { name: '', phone: '', address: '' };

// US-14: suppliers (ecza deposu) with phone number and address
export default function Suppliers() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(null); // null = closed, {} = new, {id..} = edit
  const [error, setError] = useState('');

  const load = () => api('/suppliers').then(setList).catch(() => {});
  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      if (form.id) await api(`/suppliers/${form.id}`, { method: 'PUT', body: form });
      else await api('/suppliers', { method: 'POST', body: form });
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h2>Suppliers</h2>
        {!form && <button onClick={() => setForm({ ...empty })}>+ Add supplier</button>}
      </div>

      {form && (
        <form className="card form" onSubmit={save}>
          <h3>{form.id ? 'Edit supplier' : 'Add supplier'}</h3>
          <div className="grid3">
            <label>Name<input value={form.name} onChange={set('name')} autoFocus /></label>
            <label>Phone<input value={form.phone} onChange={set('phone')} /></label>
            <label>Address<input value={form.address} onChange={set('address')} /></label>
          </div>
          {error && <div className="error">{error}</div>}
          <div className="row">
            <button>Save</button>
            <button type="button" className="secondary" onClick={() => { setForm(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}

      <table>
        <thead><tr><th>Name</th><th>Phone</th><th>Address</th><th></th></tr></thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td className="mono">{s.phone}</td>
              <td className="muted">{s.address}</td>
              <td className="r"><button className="secondary small" onClick={() => setForm({ ...s })}>Edit</button></td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan="4" className="muted">No supplier yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
