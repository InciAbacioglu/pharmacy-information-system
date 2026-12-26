import { useEffect, useState } from 'react';
import { money } from '../api.js';
import { useLoad, ErrorBox, EmptyRow, rowButton } from '../ui.jsx';
import MedicineForm from './MedicineForm.jsx';

export default function Medicines() {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const load = useLoad('/medicines' + (search ? `?q=${encodeURIComponent(search)}` : ''));
  const list = load.data || [];

  // US-09: results appear while typing (small delay so we don't call the API on every key)
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div>
      <div className="page-head">
        <h2>Medicines</h2>
        {!adding && <button onClick={() => setAdding(true)}>+ Add medicine</button>}
      </div>

      {adding && (
        <MedicineForm
          onSaved={() => { setAdding(false); load.reload(); }}
          onCancel={() => setAdding(false)}
        />
      )}

      <input
        className="search"
        aria-label="Search medicines"
        placeholder="Search by name, barcode or active ingredient (barcode scanner works here too)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />

      <ErrorBox text={load.error} onRetry={load.reload} />
      <table>
        <thead>
          <tr>
            <th>Name</th><th>Active ingredient</th><th>Barcode</th><th className="r">Price</th>
            <th className="r">Total</th><th className="r">Usable</th><th className="r">Min</th><th>Prescription</th>
          </tr>
        </thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.id} className={'clickable' + (m.low_stock ? ' low' : '')} {...rowButton(() => { window.location.hash = `#/medicines/${m.id}`; })}>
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
          <EmptyRow load={load} cols={8} text="No medicine found." />
        </tbody>
      </table>
      <p className="muted small">Low: usable stock is under the minimum stock level.</p>
    </div>
  );
}
