import { useEffect, useState } from 'react';
import { api } from './api.js';
import Login from './pages/Login.jsx';
import Medicines from './pages/Medicines.jsx';
import MedicineDetail from './pages/MedicineDetail.jsx';
import Settings from './pages/Settings.jsx';
import Accounts from './pages/Accounts.jsx';
import Suppliers from './pages/Suppliers.jsx';

// very small hash router: #/medicines, #/medicines/5, #/settings, #/accounts
function useHash() {
  const [hash, setHash] = useState(window.location.hash || '#/medicines');
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/medicines');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const hash = useHash();

  useEffect(() => {
    api('/me').then(setUser).catch(() => setUser(null));
    const out = () => setUser(null);
    window.addEventListener('logged-out', out);
    return () => window.removeEventListener('logged-out', out);
  }, []);

  if (user === undefined) return null;
  if (!user) return <Login onLogin={setUser} />;

  async function logout() {
    await api('/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  }

  let page;
  const m = hash.match(/^#\/medicines\/(\d+)/);
  if (m) page = <MedicineDetail id={Number(m[1])} />;
  else if (hash.startsWith('#/suppliers')) page = <Suppliers />;
  else if (hash.startsWith('#/settings')) page = <Settings user={user} />;
  else if (hash.startsWith('#/accounts') && user.role === 'head') page = <Accounts user={user} />;
  else page = <Medicines />;

  const active = (p) => (hash.startsWith(p) ? 'active' : '');

  return (
    <div className="layout">
      <header className="top">
        <div className="brand">Pharmacy IS</div>
        <nav>
          <a className={active('#/medicines')} href="#/medicines">Medicines</a>
          <a className={active('#/suppliers')} href="#/suppliers">Suppliers</a>
          <a className={active('#/settings')} href="#/settings">Settings</a>
          {user.role === 'head' && <a className={active('#/accounts')} href="#/accounts">Accounts</a>}
        </nav>
        <div className="who">
          {user.name} <span className="muted">({user.role === 'head' ? 'head pharmacist' : 'pharmacist'})</span>
          <button className="link" onClick={logout}>Log out</button>
        </div>
      </header>
      <main>{page}</main>
    </div>
  );
}
