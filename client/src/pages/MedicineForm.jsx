import { useState } from 'react';
import { api } from '../api.js';

const empty = { barcode: '', name: '', active_ingredient: '', unit_price: '', min_stock_level: 0, requires_prescription: false };

// used both for "add medicine" and "edit medicine" (US-08)
export default function MedicineForm({ medicine, onSaved, onCancel }) {
  const [f, setF] = useState(medicine ? { ...medicine } : empty);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    const body = { ...f, unit_price: Number(f.unit_price), min_stock_level: Number(f.min_stock_level) };
    try {
      const saved = medicine
        ? await api(`/medicines/${medicine.id}`, { method: 'PUT', body })
        : await api('/medicines', { method: 'POST', body });
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h3>{medicine ? 'Edit medicine' : 'Add medicine'}</h3>
      <div className="grid2">
        <label>Barcode<input value={f.barcode} onChange={set('barcode')} /></label>
        <label>Name<input value={f.name} onChange={set('name')} /></label>
        <label>Active ingredient<input value={f.active_ingredient} onChange={set('active_ingredient')} /></label>
        <label>Unit price (TL)<input type="number" step="0.01" value={f.unit_price} onChange={set('unit_price')} /></label>
        <label>Minimum stock level<input type="number" value={f.min_stock_level} onChange={set('min_stock_level')} /></label>
        <label className="check">
          <input type="checkbox" checked={f.requires_prescription} onChange={set('requires_prescription')} />
          Requires prescription
        </label>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="row">
        <button>Save</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
