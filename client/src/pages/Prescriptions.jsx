import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useLoad, useSubmit, ErrorBox, EmptyRow, rowButton } from '../ui.jsx';

const todayIso = () => new Date().toISOString().slice(0, 10);
const TYPE = { normal: 'Normal', red: 'Red', green: 'Green' };

// US-01: prescriptions are entered here; filling them in a sale comes with US-05 (Sprint 3)
export default function Prescriptions() {
  const load = useLoad('/prescriptions');
  const list = load.data || [];
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');

  async function toggle(id) {
    if (open?.id === id) return setOpen(null);
    setError('');
    try {
      setOpen(await api(`/prescriptions/${id}`));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h2>Prescriptions</h2>
        {!adding && <button onClick={() => setAdding(true)}>+ Enter prescription</button>}
      </div>
      {adding && <PrescriptionForm onSaved={() => { setAdding(false); load.reload(); }} onCancel={() => setAdding(false)} />}

      <ErrorBox text={load.error} onRetry={load.reload} />
      <ErrorBox text={error} />
      <table>
        <thead><tr><th>Number</th><th>Date</th><th>Type</th><th>Doctor</th><th>Patient</th><th className="r">Items</th></tr></thead>
        <tbody>
          {list.map((p) => [
            <tr key={p.id} className="clickable" aria-expanded={open?.id === p.id} {...rowButton(() => toggle(p.id))}>
              <td className="mono">{p.prescription_number}</td>
              <td>{new Date(p.issue_date + 'T00:00:00').toLocaleDateString('tr-TR')}</td>
              <td><span className={`tag ${p.type}`}>{TYPE[p.type]}</span></td>
              <td>{p.doctor}</td>
              <td>{p.patient}</td>
              <td className="r">{p.item_count}</td>
            </tr>,
            open?.id === p.id && (
              <tr key={`${p.id}-items`} className="sub">
                <td colSpan="6">
                  <div className="small muted">National ID {open.national_id} · {open.specialty || 'no specialty'}</div>
                  {open.items.map((it, i) => (
                    <div key={i} className="small">{it.quantity} x {it.name} <span className="muted">({it.dosage})</span></div>
                  ))}
                </td>
              </tr>
            ),
          ])}
          <EmptyRow load={load} cols={6} text="No prescription entered yet." />
        </tbody>
      </table>
    </div>
  );
}

function PrescriptionForm({ onSaved, onCancel }) {
  const [f, setF] = useState({ prescription_number: '', issue_date: todayIso(), type: 'normal' });
  const doctorList = useLoad('/doctors');
  const doctors = doctorList.data || [];
  const [doctorId, setDoctorId] = useState('');
  const [newDoctor, setNewDoctor] = useState({ name: '', surname: '', specialty: '' });
  const [nid, setNid] = useState('');
  const [patient, setPatient] = useState(null); // found patient
  const [newPatient, setNewPatient] = useState(null); // {name, surname, phone} when not found
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const { busy, error, setError, run } = useSubmit();
  const finding = useSubmit();
  const nidNow = useRef(''); // the ID in the box, to ignore an answer for an older one

  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    let live = true;
    const t = setTimeout(() => api(`/medicines?q=${encodeURIComponent(q.trim())}`)
      .then((r) => live && setFound(r.slice(0, 6)))
      .catch((err) => live && setError(err.message)), 200);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  function changeNid(value) {
    nidNow.current = value;
    setNid(value);
    setPatient(null);
    setNewPatient(null);
    finding.setError('');
  }

  function findPatient() {
    const asked = nid;
    setPatient(null);
    setNewPatient(null);
    finding.run(async () => {
      try {
        const p = await api(`/patients/${encodeURIComponent(asked.trim())}`);
        if (nidNow.current === asked) setPatient(p);
      } catch (err) {
        if (nidNow.current !== asked) return;
        if (err.status !== 404) throw err; // the server has a problem, we don't know if the patient exists
        setNewPatient({ name: '', surname: '', phone: '' }); // not found: add a new patient here
      }
    });
  }

  // Enter in these two boxes must not save the whole prescription
  const onEnter = (action) => (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    action();
  };

  const addItem = (m) => {
    if (!items.some((it) => it.medicine_id === m.id)) setItems([...items, { medicine_id: m.id, name: m.name, quantity: 1, dosage: '' }]);
    setQ('');
    setFound([]);
  };
  const setItem = (i, k, v) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  function save(e) {
    e.preventDefault();
    if (!doctorId && doctors.length > 0) return setError('Choose a doctor, or add a new one.');
    if (!patient && !newPatient) return setError('Enter the national ID and press Find first.');
    const body = {
      ...f,
      ...(doctorId === 'new' || !doctorId ? { doctor: newDoctor } : { doctor_id: Number(doctorId) }),
      ...(patient ? { patient_id: patient.id } : { patient: { ...newPatient, national_id: nid.trim() } }),
      items: items.map((it) => ({ medicine_id: it.medicine_id, quantity: Number(it.quantity), dosage: it.dosage })),
    };
    run(async () => {
      await api('/prescriptions', { method: 'POST', body });
      onSaved();
    });
  }

  return (
    <form className="card form" onSubmit={save}>
      <h3>Enter prescription</h3>
      <div className="grid3">
        <label>Prescription number
          <input value={f.prescription_number} onChange={(e) => setF({ ...f, prescription_number: e.target.value })} autoFocus />
        </label>
        <label>Issue date
          <input type="date" value={f.issue_date} onChange={(e) => setF({ ...f, issue_date: e.target.value })} />
        </label>
        <label>Type
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="normal">Normal</option><option value="red">Red</option><option value="green">Green</option>
          </select>
        </label>
      </div>

      <div className="grid2">
        <div>
          <label>Doctor
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Choose a doctor</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name} {d.surname}{d.specialty ? ` (${d.specialty})` : ''}</option>)}
              <option value="new">+ New doctor</option>
            </select>
          </label>
          {(doctorId === 'new' || (doctorId === '' && doctors.length === 0)) && (
            <div className="sub-form">
              <input placeholder="Name" value={newDoctor.name} onChange={(e) => setNewDoctor({ ...newDoctor, name: e.target.value })} />
              <input placeholder="Surname" value={newDoctor.surname} onChange={(e) => setNewDoctor({ ...newDoctor, surname: e.target.value })} />
              <input placeholder="Specialty" value={newDoctor.specialty} onChange={(e) => setNewDoctor({ ...newDoctor, specialty: e.target.value })} />
            </div>
          )}
        </div>
        <div>
          <label>Patient national ID
            <div className="row">
              <input value={nid} maxLength="11" inputMode="numeric" onChange={(e) => changeNid(e.target.value)}
                onKeyDown={onEnter(() => nid.trim().length === 11 && findPatient())} />
              <button type="button" className="secondary" onClick={findPatient} disabled={nid.trim().length !== 11 || finding.busy}>Find</button>
            </div>
          </label>
          <ErrorBox text={finding.error} />
          {patient && <div className="ok small">{patient.name} {patient.surname}</div>}
          {newPatient && (
            <div className="sub-form">
              <span className="muted small">New patient</span>
              <input placeholder="Name" value={newPatient.name} onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })} />
              <input placeholder="Surname" value={newPatient.surname} onChange={(e) => setNewPatient({ ...newPatient, surname: e.target.value })} />
              <input placeholder="Phone" value={newPatient.phone} onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })} />
            </div>
          )}
        </div>
      </div>

      <ErrorBox text={doctorList.error && 'The doctor list could not be loaded.'} onRetry={doctorList.reload} />

      <h3>Items</h3>
      <div className="picker">
        <input value={q} aria-label="Search a medicine to add" onChange={(e) => setQ(e.target.value)} placeholder="Search a medicine to add"
          onKeyDown={onEnter(() => found.length === 1 && addItem(found[0]))} />
        {found.length > 0 && (
          <div className="drop">
            {found.map((m) => <button type="button" key={m.id} onClick={() => addItem(m)}>{m.name} <span className="muted small">{m.active_ingredient}</span></button>)}
          </div>
        )}
      </div>
      {items.length > 0 && (
        <table className="items">
          <thead><tr><th>Medicine</th><th style={{ width: 90 }}>Quantity</th><th>Dosage</th><th></th></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={it.medicine_id}>
                <td>{it.name}</td>
                <td><input type="number" min="1" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} style={{ width: 70 }} /></td>
                <td><input value={it.dosage} placeholder="e.g. 2 x 1 after meals" onChange={(e) => setItem(i, 'dosage', e.target.value)} /></td>
                <td className="r"><button type="button" className="secondary small" onClick={() => setItems(items.filter((_, j) => j !== i))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <ErrorBox text={error} />
      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={busy}>{busy ? 'Saving...' : 'Save prescription'}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
