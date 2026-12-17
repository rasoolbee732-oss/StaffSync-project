import { useState } from 'react';
import { api } from '../api';
import { Alert, Badge, Form, Page, Table, useAction, useAuth, useData } from '../ui';

const time = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');
const name = (r) => r.user?.name ?? 'Former user';

/** Employee dropdown for managers, HR and admins */
function useTeam() {
  const { user } = useAuth();
  const canManage = user.role !== 'employee';
  const { data } = useData(canManage ? '/users/options' : null);
  const field = {
    name: 'user', label: 'Employee', type: 'select', required: true,
    options: (data ?? []).filter((u) => u._id !== user._id).map((u) => [u._id, u.name]),
  };
  return { user, canManage, field };
}

const post = (path, reload) => async (body) => {
  await api(path, { method: 'POST', body });
  reload();
};

export function Attendance() {
  const { data, error, reload } = useData('/attendance');
  const action = useAction(reload);
  return (
    <Page title="Attendance">
      <Alert>{error || action.error}</Alert>
      <div className="flex gap-2">
        <button className="btn" onClick={() => action.run('/attendance/check-in', { method: 'POST' })}>Check in</button>
        <button className="btn-light" onClick={() => action.run('/attendance/check-out', { method: 'POST' })}>Check out</button>
      </div>
      <Table rows={data} columns={[
        ['Date', (r) => r.date],
        ['Employee', name],
        ['In', (r) => time(r.checkIn)],
        ['Out', (r) => time(r.checkOut)],
        ['Hours', (r) => r.hours ?? '—'],
        ['Status', (r) => <Badge value={r.status} />],
      ]} />
    </Page>
  );
}

export function Leaves() {
  const { user, canManage } = useTeam();
  const { data, error, reload } = useData('/leaves');
  const action = useAction(reload);
  const review = (id, status) => action.run(`/leaves/${id}/review`, { method: 'PUT', body: { status } });
  return (
    <Page title="Leave">
      <Alert>{error || action.error}</Alert>
      <Form title="Apply for leave" submit="Apply" onSubmit={post('/leaves', reload)} fields={[
        { name: 'type', label: 'Type', type: 'select', required: true, options: ['casual', 'sick', 'earned', 'unpaid'].map((t) => [t, t]) },
        { name: 'from', label: 'From', type: 'date', required: true },
        { name: 'to', label: 'To', type: 'date', required: true },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
      ]} />
      <Table rows={data} columns={[
        ['Employee', name],
        ['Type', (l) => <span className="capitalize">{l.type}</span>],
        ['Dates', (l) => `${l.from} to ${l.to} (${l.days}d)`],
        ['Reason', (l) => l.reason],
        ['Status', (l) => <Badge value={l.status} />],
        ['', (l) => {
          if (l.status !== 'pending') return null;
          if (l.user?._id === user._id)
            return <button className="btn-light" onClick={() => action.run(`/leaves/${l._id}/cancel`, { method: 'PUT' })}>Cancel</button>;
          return canManage && (
            <div className="flex gap-2">
              <button className="btn-light" onClick={() => review(l._id, 'approved')}>Approve</button>
              <button className="btn-light" onClick={() => review(l._id, 'rejected')}>Reject</button>
            </div>
          );
        }],
      ]} />
    </Page>
  );
}

export function Payroll() {
  const { user, field } = useTeam();
  const isHr = ['admin', 'hr'].includes(user.role);
  const { data, error, reload } = useData('/payroll');
  const action = useAction(reload);
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  return (
    <Page title="Payroll">
      <Alert>{error || action.error}</Alert>
      {isHr && (
        <Form title="Add salary record" onSubmit={post('/payroll', reload)} fields={[
          field,
          { name: 'month', label: 'Month', type: 'month', required: true },
          { name: 'basic', label: 'Basic (INR)', type: 'number', min: 0, required: true },
          { name: 'allowances', label: 'Allowances', type: 'number', min: 0 },
          { name: 'deductions', label: 'Deductions', type: 'number', min: 0 },
        ]} />
      )}
      <Table rows={data} columns={[
        ['Month', (p) => p.month],
        ['Employee', name],
        ['Basic', (p) => inr(p.basic)],
        ['Allowances', (p) => inr(p.allowances)],
        ['Deductions', (p) => inr(p.deductions)],
        ['Net', (p) => <b>{inr(p.net)}</b>],
        ['Status', (p) => <Badge value={p.status} />],
        ['', (p) => isHr && p.status === 'pending' && p.user?._id !== user._id &&
          <button className="btn-light" onClick={() => action.run(`/payroll/${p._id}/paid`, { method: 'PUT' })}>Mark paid</button>],
      ]} />
      <Converter />
    </Page>
  );
}

function Converter() {
  const [result, setResult] = useState(null);
  return (
    <>
      <Form title="Currency converter (from INR)" submit="Convert" initial={{ to: 'USD' }}
        onSubmit={async ({ amount, to }) =>
          setResult(await api(`/external/convert?amount=${encodeURIComponent(amount)}&to=${encodeURIComponent(to)}`))}
        fields={[
          { name: 'amount', label: 'Amount (INR)', type: 'number', min: 0, required: true },
          { name: 'to', label: 'Currency', type: 'select', required: true, options: ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY'].map((c) => [c, c]) },
        ]} />
      {result && <p className="card">₹{result.amount} = <b>{result.result} {result.to}</b> <span className="text-xs text-slate-500">({result.source})</span></p>}
    </>
  );
}

export function Shifts() {
  const { canManage, field } = useTeam();
  const { data, error, reload } = useData('/shifts');
  const action = useAction(reload);
  return (
    <Page title="Work shifts">
      <Alert>{error || action.error}</Alert>
      {canManage && (
        <Form title="Assign shift" submit="Assign" onSubmit={post('/shifts', reload)} fields={[
          field,
          { name: 'title', label: 'Shift name', required: true },
          { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'start', label: 'Start', type: 'time', required: true },
          { name: 'end', label: 'End', type: 'time', required: true },
        ]} />
      )}
      <Table rows={data} columns={[
        ['Date', (s) => s.date],
        ['Employee', name],
        ['Shift', (s) => s.title],
        ['Time', (s) => `${s.start} – ${s.end}`],
        ['', (s) => canManage &&
          <button className="btn-light" onClick={() => action.run(`/shifts/${s._id}`, { method: 'DELETE' })}>Remove</button>],
      ]} />
    </Page>
  );
}

export function Performance() {
  const { canManage, field } = useTeam();
  const { data, error, reload } = useData('/performance');
  return (
    <Page title="Performance">
      <Alert>{error}</Alert>
      {canManage && (
        <Form title="Add review" onSubmit={post('/performance', reload)} fields={[
          field,
          { name: 'period', label: 'Period (e.g. Q4 2026)', required: true },
          { name: 'rating', label: 'Rating', type: 'select', required: true, options: [1, 2, 3, 4, 5].map((n) => [n, `${n} / 5`]) },
          { name: 'goals', label: 'Goals', type: 'textarea' },
          { name: 'comments', label: 'Comments', type: 'textarea' },
        ]} />
      )}
      <Table rows={data} columns={[
        ['Employee', name],
        ['Period', (r) => r.period],
        ['Rating', (r) => `${r.rating} / 5`],
        ['Goals', (r) => r.goals || '—'],
        ['Comments', (r) => r.comments || '—'],
      ]} />
    </Page>
  );
}
