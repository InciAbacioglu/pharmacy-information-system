import { useEffect, useState } from 'react';
import { api, money } from '../api.js';
import MedicineForm from './MedicineForm.jsx';

export default function Medicines() {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);

  // US-09: results appear while typing (small delay so we don't call the API on every key)
  useEffect(() => {
    const t = setTimeout(() => {
      api('/medicines' + (q ? `?q=${encodeURIComponent(q)}` : '')).then(setList).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q, reload]);

  return (
    <div>
      <div className="page-head">
        <h2>Medicines</h2>
        {!adding && <button onClick={() => setAdding(true)}>+ Add medicine</button>}
      </div>

      {adding && (
        <MedicineForm
          onSaved={() => { setAdding(false); setReload(reload + 1); }}
          onCancel={() => setAdding(false)}
        />
      )}

      <input
        className="search"
        placeholder="Search by name, barcode or active ingredient (barcode scanner works here too)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />

      <table>
        <thead>
          <tr>
            <th>Name</th><th>Active ingredient</th><th>Barcode</th><th className="r">Price</th>
            <th className="r">Total</th><th className="r">Usable</th><th className="r">Min</th><th>Prescription</th>
          </tr>
        </thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.id} className={'clickable' + (m.low_stock ? ' low' : '')} onClick={() => { window.location.hash = `#/medicines/${m.id}`; }}>
              <td className="name">{m.name}{m.low_stock && <span className="tag red">Low</span>}</td>
              <td className="muted">{m.active_ingredient}</td>
              <td className="mono">{m.barcode}</td>
              <td className="r">{money(m.unit_price)}</td>
              <td className="r">{m.total_stock}</td>
              <td className="r strong">{m.usable_stock}</td>
              <td className="r">{m.min_stock_level}</td>
              <td>{m.requires_prescription && <span className="tag">Rx</span>}</td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan="8" className="muted">No medicine found.</td></tr>}
        </tbody>
      </table>
      <p className="muted small">Low: usable stock is under the minimum stock level.</p>
    </div>
  );
}
