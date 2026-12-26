import { useState } from 'react';
import { api } from '../api.js';
import { useLoad, useSubmit, ErrorBox, EmptyRow } from '../ui.jsx';

const empty = { name: '', phone: '', address: '' };

// US-14: suppliers (ecza deposu) with phone number and address
export default function Suppliers() {
  const load = useLoad('/suppliers');
  const list = load.data || [];
  const [form, setForm] = useState(null); // null = closed, {} = new, {id..} = edit
  const { busy, error, setError, run } = useSubmit();

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function save(e) {
    e.preventDefault();
    run(async () => {
      if (form.id) await api(`/suppliers/${form.id}`, { method: 'PUT', body: form });
      else await api('/suppliers', { method: 'POST', body: form });
      setForm(null);
      load.reload();
    });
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
          <ErrorBox text={error} />
          <div className="row">
            <button disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
            <button type="button" className="secondary" onClick={() => { setForm(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}

      <ErrorBox text={load.error} onRetry={load.reload} />
      <table>
        <thead><tr><th>Name</th><th>Phone</th><th>Address</th><th></th></tr></thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td className="mono">{s.phone}</td>
              <td className="muted">{s.address}</td>
              <td className="r"><button className="secondary small" onClick={() => { setError(''); setForm({ ...s }); }}>Edit</button></td>
            </tr>
          ))}
          <EmptyRow load={load} cols={4} text="No supplier yet." />
        </tbody>
      </table>
    </div>
  );
}
