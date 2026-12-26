import { Component, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// Loads a list or a record. Answers that come late (for an older search) are ignored.
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    api(path)
      .then((data) => live && setState({ data, from: path, error: '', loading: false }))
      .catch((e) => live && setState((s) => ({
        // old rows stay only if they belong to the same path
        data: s.from === path ? s.data : null, from: s.from, error: e.message, loading: false,
      })));
    return () => { live = false; };
  }, [path, turn]);
  return { ...state, reload: () => setTurn((t) => t + 1) };
}

// Runs a save once: a second click does nothing until the first one is finished.
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function run(job) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function ErrorBox({ text, onRetry }) {
  if (!text) return null;
  return (
    <div className="error" role="alert">
      {text}
      {onRetry && <button type="button" className="secondary small retry" onClick={onRetry}>Try again</button>}
    </div>
  );
}

// last row of a table when there is nothing to list
export function EmptyRow({ load, cols, text }) {
  if (load.data?.length > 0) return null;
  if (load.error) return <tr><td colSpan={cols} className="muted">Could not be loaded.</td></tr>;
  return <tr><td colSpan={cols} className="muted">{load.data ? text : 'Loading...'}</td></tr>;
}

// a table row that opens with a click, Enter or Space
export const rowButton = (onOpen) => ({
  tabIndex: 0,
  onClick: onOpen,
  onKeyDown: (e) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onOpen();
  },
});

// if a page crashes, show a message instead of an empty white screen
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="card form narrow" role="alert">
        <h3>This page could not be shown</h3>
        <p className="muted">Reload the page. A sale that is not finished yet is kept.</p>
        <button onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
