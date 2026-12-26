import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

// past sales of a day; old lines keep the price of the moment of sale
export default function Sales() {
  const [date, setDate] = useState(todayIso());
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(null);

  useEffect(() => { api(`/sales?date=${date}`).then(setList).catch(() => {}); setOpen(null); }, [date]);

  async function toggle(id) {
    if (open?.id === id) return setOpen(null);
    setOpen(await api(`/sales/${id}`));
  }

  return (
    <div>
      <a href="#/sale" className="back">&larr; New sale</a>
      <div className="page-head">
        <h2>Past sales</h2>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <table>
        <thead><tr><th>Sale</th><th>Time</th><th>Pharmacist</th><th>Payment</th><th className="r">Total</th></tr></thead>
        <tbody>
          {list.map((s) => [
            <tr key={s.id} className="clickable" onClick={() => toggle(s.id)}>
              <td className="mono">{s.sale_number}</td>
              <td>{new Date(s.date_time).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</td>
              <td>{s.pharmacist}</td>
              <td><span className="tag">{s.payment_method === 'cash' ? 'Cash' : 'Card'}</span></td>
              <td className="r strong">{money(s.total_amount)}</td>
            </tr>,
            open?.id === s.id && (
              <tr key={`${s.id}-lines`} className="sub">
                <td colSpan="5">
                  {open.lines.map((l, i) => (
                    <div key={i} className="small">
                      {l.quantity} x {l.name} <span className="muted">(batch {l.batch_number})</span> {money(l.unit_price_at_sale)}
                    </div>
                  ))}
                </td>
              </tr>
            ),
          ])}
          {list.length === 0 && <tr><td colSpan="5" className="muted">No sale on this day.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
