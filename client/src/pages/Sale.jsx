import { useEffect, useRef, useState } from 'react';
import { api, money } from '../api.js';
import { createQueue } from '../queue.js';
import { ErrorBox } from '../ui.jsx';

// Counter sale: US-04 (scan barcodes, cash or card), US-06 (batch that
// expires first, change by hand), US-07 (prescription-only medicines are stopped)
export default function Sale() {
  const [sale, setSale] = useState(null);
  const [barcode, setBarcode] = useState('');
  const [qty, setQty] = useState(1);
  const [payment, setPayment] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [batches, setBatches] = useState({}); // medicine id -> batches, for the batch list of a line
  const [waiting, setWaiting] = useState(0); // requests that are not answered yet
  const box = useRef(null);
  const queue = useRef(null);
  const paying = useRef(false); // a second click on Finish sale does nothing
  if (!queue.current) queue.current = createQueue();

  // the sale in the session, or a new one
  const currentSale = async () => (await api('/sale')) || api('/sale', { method: 'POST' });

  // every change of the sale goes through the queue, in the order of the scans
  async function inOrder(job) {
    setWaiting((n) => n + 1);
    try {
      await queue.current(job);
    } finally {
      setWaiting((n) => n - 1);
    }
  }

  const start = () => {
    setError('');
    return inOrder(async () => setSale(await currentSale())).catch((e) => setError(e.message));
  };
  useEffect(() => { start(); }, []);

  const loadBatches = (id) => api(`/medicines/${id}`)
    .then((m) => setBatches((b) => ({ ...b, [id]: m.batches.filter((x) => !x.expired) })))
    .catch(() => {});

  // load the batches of every medicine in the sale once
  useEffect(() => {
    if (!sale) return;
    for (const l of sale.lines) if (!batches[l.medicine_id]) loadBatches(l.medicine_id);
  }, [sale]);

  async function call(fn) {
    setError('');
    box.current?.focus();
    try {
      await inOrder(async () => setSale(await fn()));
    } catch (err) {
      setError(err.message);
      // show what the server really has, for example after a lost answer
      inOrder(async () => setSale(await currentSale())).catch(() => {});
    }
  }

  function scan(e) {
    e.preventDefault();
    if (!barcode.trim()) return;
    setDone(null);
    call(() => api('/sale/items', { method: 'POST', body: { barcode: barcode.trim(), quantity: Number(qty) } }));
    setBarcode('');
    setQty(1);
  }

  const changeBatch = (i, batchId) =>
    call(() => api(`/sale/lines/${i}`, { method: 'PUT', body: { batch_id: Number(batchId) } }));
  const remove = (i) => call(() => api(`/sale/lines/${i}`, { method: 'DELETE' }));

  async function finish() {
    if (paying.current) return;
    paying.current = true;
    await call(async () => {
      let s;
      try {
        s = await api('/sale/payment', { method: 'POST', body: { payment_method: payment } });
      } catch (err) {
        if (err.status === 0) err.message = 'The server did not answer. Look at Past sales before you try again, the sale may be saved.';
        throw err;
      }
      setDone(s);
      setPayment('');
      setBatches({});
      return api('/sale', { method: 'POST' });
    });
    paying.current = false;
  }

  function cancel() {
    call(async () => {
      const s = await api('/sale', { method: 'POST' }); // a new sale replaces the old one
      setPayment('');
      return s;
    });
  }

  if (!sale) return error ? <ErrorBox text={error} onRetry={start} /> : <p className="muted">Loading...</p>;

  return (
    <div>
      <div className="page-head">
        <h2>New sale</h2>
        <a href="#/sales">Past sales &rarr;</a>
      </div>

      <form className="card scan" onSubmit={scan}>
        <label className="grow">Barcode
          <input ref={box} value={barcode} onChange={(e) => setBarcode(e.target.value)}
            placeholder="Scan the box or type the barcode and press Enter" autoFocus />
        </label>
        <label>Quantity
          <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} style={{ width: 80 }} />
        </label>
        <button>Add</button>
      </form>

      <ErrorBox text={error} />
      {done && <div className="ok" role="status">Sale {done.sale_number} saved: {money(done.total_amount)} ({done.payment_method}).</div>}

      <table>
        <thead>
          <tr>
            <th>Medicine</th><th>Batch</th><th>Expiry</th><th className="r">Qty</th>
            <th className="r">Unit price</th><th className="r">Line total</th><th></th>
          </tr>
        </thead>
        <tbody>
          {sale.lines.map((l, i) => (
            <tr key={`${l.medicine_id}-${l.batch_id}`}>
              <td>{l.name}<div className="muted small mono">{l.barcode}</div></td>
              <td>
                <select aria-label={`Batch of ${l.name}`} disabled={waiting > 0} value={l.batch_id} onChange={(e) => changeBatch(i, e.target.value)}>
                  {(batches[l.medicine_id] || [{ id: l.batch_id, batch_number: l.batch_number, quantity: '' }]).map((b) => (
                    <option key={b.id} value={b.id}>{b.batch_number}{b.quantity !== '' ? ` (${b.quantity} in stock)` : ''}</option>
                  ))}
                </select>
                {l.manual && <span className="muted small"> by hand</span>}
              </td>
              <td>{new Date(l.expiry_date + 'T00:00:00').toLocaleDateString('tr-TR')}</td>
              <td className="r">{l.quantity}</td>
              <td className="r">{money(l.unit_price)}</td>
              <td className="r strong">{money(l.quantity * l.unit_price)}</td>
              <td className="r"><button className="secondary small" disabled={waiting > 0} onClick={() => remove(i)}>Remove</button></td>
            </tr>
          ))}
          {sale.lines.length === 0 && <tr><td colSpan="7" className="muted">Scan a barcode to start.</td></tr>}
        </tbody>
      </table>

      <div className="sale-foot card">
        <div className="pay">
          <span className="muted">Payment</span>
          <label className="radio"><input type="radio" name="pay" checked={payment === 'cash'} onChange={() => setPayment('cash')} /> Cash</label>
          <label className="radio"><input type="radio" name="pay" checked={payment === 'card'} onChange={() => setPayment('card')} /> Card</label>
        </div>
        <div className="sum">Total <b>{money(sale.total)}</b></div>
        <div className="row">
          <button className="secondary" onClick={cancel} disabled={sale.lines.length === 0 || waiting > 0}>Cancel sale</button>
          <button onClick={finish} disabled={sale.lines.length === 0 || !payment || waiting > 0}>Finish sale</button>
        </div>
      </div>
      <p className="muted small">Boxes are taken from the batch that expires first. If the box in your hand is from another batch, change it in the list.</p>
    </div>
  );
}
