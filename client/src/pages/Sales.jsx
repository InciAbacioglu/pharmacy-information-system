import { useEffect, useState } from 'react';
import { api, money } from '../api.js';
import { useLoad, ErrorBox, EmptyRow, rowButton } from '../ui.jsx';

const todayIso = () => new Date().toISOString().slice(0, 10);

// past sales of a day; old lines keep the price of the moment of sale
export default function Sales() {
  const [date, setDate] = useState(todayIso());
  const load = useLoad(`/sales?date=${date}`);
  const list = load.data || [];
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { setOpen(null); setError(''); }, [date]);

  async function toggle(id) {
    if (open?.id === id) return setOpen(null);
    setError('');
    try {
      setOpen(await api(`/sales/${id}`));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <a href="#/sale" className="back">&larr; New sale</a>
      <div className="page-head">
        <h2>Past sales</h2>
        <input type="date" aria-label="Day" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      <ErrorBox text={load.error} onRetry={load.reload} />
      <ErrorBox text={error} />
      <table>
        <thead><tr><th>Sale</th><th>Time</th><th>Pharmacist</th><th>Payment</th><th className="r">Total</th></tr></thead>
        <tbody>
          {list.map((s) => [
            <tr key={s.id} className="clickable" aria-expanded={open?.id === s.id} {...rowButton(() => toggle(s.id))}>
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
          <EmptyRow load={load} cols={5} text="No sale on this day." />
        </tbody>
      </table>
    </div>
  );
}
