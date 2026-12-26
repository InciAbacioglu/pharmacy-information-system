import { useState } from 'react';
import { api, money } from '../api.js';
import { useLoad, useSubmit, ErrorBox } from '../ui.jsx';
import MedicineForm from './MedicineForm.jsx';

export default function MedicineDetail({ id }) {
  const load = useLoad(`/medicines/${id}`);
  const m = load.data;
  const [editing, setEditing] = useState(false);
  const [batch, setBatch] = useState({ batch_number: '', expiry_date: '', quantity: '' });
  const { busy, error, run } = useSubmit();
  const [msg, setMsg] = useState('');

  // US-10: receive stock
  function receive(e) {
    e.preventDefault();
    setMsg('');
    run(async () => {
      await api(`/medicines/${id}/batches`, { method: 'POST', body: { ...batch, quantity: Number(batch.quantity) } });
      setMsg(`Batch ${batch.batch_number} added.`);
      setBatch({ batch_number: '', expiry_date: '', quantity: '' });
      load.reload();
    });
  }

  if (!m) {
    return (
      <div>
        <a href="#/medicines" className="back">&larr; Medicines</a>
        {load.error ? <ErrorBox text={load.error} onRetry={load.reload} /> : <p className="muted">Loading...</p>}
      </div>
    );
  }

  return (
    <div>
      <a href="#/medicines" className="back">&larr; Medicines</a>
      <ErrorBox text={load.error} onRetry={load.reload} />
      <div className="page-head">
        <h2>{m.name}</h2>
        {!editing && <button className="secondary" onClick={() => setEditing(true)}>Edit</button>}
      </div>

      {editing ? (
        <MedicineForm medicine={m} onSaved={() => { setEditing(false); load.reload(); }} onCancel={() => setEditing(false)} />
      ) : (
        <div className="facts">
          <div><span>Barcode</span>{m.barcode}</div>
          <div><span>Active ingredient</span>{m.active_ingredient}</div>
          <div><span>Unit price</span>{money(m.unit_price)}</div>
          <div><span>Prescription</span>{m.requires_prescription ? 'Required' : 'Not required'}</div>
        </div>
      )}

      <div className="stock-boxes">
        <div className="box"><span>Total stock</span><b>{m.total_stock}</b></div>
        <div className={'box ' + (m.low_stock ? 'bad' : '')}><span>Usable stock</span><b>{m.usable_stock}</b></div>
        <div className="box"><span>Minimum level</span><b>{m.min_stock_level}</b></div>
      </div>
      <p className="muted small">
        Usable stock leaves out batches that expire in the next {m.close_to_expiry_days} days.
      </p>

      <h3>Batches</h3>
      <table>
        <thead><tr><th>Batch number</th><th>Expiry date</th><th className="r">Days left</th><th className="r">Quantity</th><th></th></tr></thead>
        <tbody>
          {m.batches.map((b) => (
            <tr key={b.id} className={b.close_to_expiry ? 'warn' : ''}>
              <td className="mono">{b.batch_number}</td>
              <td>{new Date(b.expiry_date + 'T00:00:00').toLocaleDateString('tr-TR')}</td>
              <td className="r">{b.days_left}</td>
              <td className="r">{b.quantity}</td>
              <td>{b.expired ? <span className="tag red">Expired</span> : b.close_to_expiry ? <span className="tag amber">Close to expiry</span> : ''}</td>
            </tr>
          ))}
          {m.batches.length === 0 && <tr><td colSpan="5" className="muted">No stock for this medicine.</td></tr>}
        </tbody>
      </table>

      <form className="card form" onSubmit={receive}>
        <h3>Receive stock</h3>
        <div className="grid3">
          <label>Batch number
            <input value={batch.batch_number} onChange={(e) => setBatch({ ...batch, batch_number: e.target.value })} />
          </label>
          <label>Expiry date
            <input type="date" value={batch.expiry_date} onChange={(e) => setBatch({ ...batch, expiry_date: e.target.value })} />
          </label>
          <label>Quantity (boxes)
            <input type="number" min="1" value={batch.quantity} onChange={(e) => setBatch({ ...batch, quantity: e.target.value })} />
          </label>
        </div>
        <ErrorBox text={error} />
        {msg && <div className="ok">{msg}</div>}
        <button disabled={busy}>{busy ? 'Adding...' : 'Add batch'}</button>
      </form>
    </div>
  );
}
