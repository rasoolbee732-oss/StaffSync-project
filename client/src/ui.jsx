import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

/** Load data from the API. Pass null to skip. */
export function useData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    if (!path) return;
    api(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, reload };
}

/** Run a button action and show its error, if any. */
export function useAction(after) {
  const [error, setError] = useState('');
  const run = async (path, options) => {
    try {
      await api(path, options);
      setError('');
      after?.();
    } catch (e) {
      setError(e.message);
    }
  };
  return { run, error };
}

export const Alert = ({ children }) =>
  children ? <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p> : null;

export const Page = ({ title, children }) => (
  <div className="space-y-4">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {children}
  </div>
);

const colors = {
  approved: 'bg-green-100 text-green-800', present: 'bg-green-100 text-green-800', paid: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800', pending: 'bg-amber-100 text-amber-800', 'half-day': 'bg-amber-100 text-amber-800',
};
export const Badge = ({ value }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${colors[value] ?? 'bg-slate-100'}`}>{value}</span>
);

export function Table({ columns, rows }) {
  if (!rows) return <p className="card text-sm text-slate-500">Loading…</p>;
  if (!rows.length) return <p className="card text-sm text-slate-500">No records yet.</p>;
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr>{columns.map(([label]) => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row._id ?? i} className="border-b border-slate-100 last:border-0">
              {columns.map(([label, render]) => <td key={label} className="px-4 py-3">{render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** fields: [{ name, label, type, options: [[value, text]], required }] */
export function Form({ title, fields, initial = {}, submit = 'Save', onSubmit, onCancel }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  async function handle(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(values);
      setValues(initial);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handle} className="card">
      {title && <h2 className="mb-3 font-semibold">{title}</h2>}
      <Alert>{error}</Alert>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(({ name, label, type = 'text', options, ...rest }) => (
          <label key={name} className="text-sm">
            <span className="mb-1 block text-slate-600">{label}</span>
            {type === 'select' ? (
              <select value={values[name] ?? ''} onChange={set(name)} {...rest}>
                <option value="">Select…</option>
                {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            ) : type === 'textarea' ? (
              <textarea rows="3" value={values[name] ?? ''} onChange={set(name)} {...rest} />
            ) : (
              <input type={type} value={values[name] ?? ''} onChange={set(name)} {...rest} />
            )}
          </label>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <button className="btn" disabled={busy}>{submit}</button>
        {onCancel && <button type="button" className="btn-light" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
