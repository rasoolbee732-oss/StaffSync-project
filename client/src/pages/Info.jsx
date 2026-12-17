import { api, getToken } from '../api';
import { Alert, Form, Page, Table, useAction, useAuth, useData } from '../ui';

const when = (d) => new Date(d).toLocaleString();

export function Announcements() {
  const { user } = useAuth();
  const { data, error, reload } = useData('/announcements');
  const action = useAction(reload);
  return (
    <Page title="Announcements">
      <Alert>{error || action.error}</Alert>
      {user.role !== 'employee' && (
        <Form title="New announcement" submit="Publish" fields={[
          { name: 'title', label: 'Title', required: true },
          { name: 'body', label: 'Message', type: 'textarea', required: true },
        ]} onSubmit={async (body) => { await api('/announcements', { method: 'POST', body }); reload(); }} />
      )}
      {data?.map((a) => (
        <article key={a._id} className="card">
          <h2 className="font-semibold">{a.title}</h2>
          <p className="my-2 whitespace-pre-wrap text-sm">{a.body}</p>
          <p className="text-xs text-slate-500">{a.by?.name} · {when(a.createdAt)}</p>
          {['admin', 'hr'].includes(user.role) && (
            <button className="btn-light mt-2" onClick={() => confirm('Delete this announcement?') && action.run(`/announcements/${a._id}`, { method: 'DELETE' })}>Delete</button>
          )}
        </article>
      ))}
    </Page>
  );
}

export function Notifications() {
  const { data, error, reload } = useData('/notifications');
  const action = useAction(reload);
  return (
    <Page title="Notifications">
      <Alert>{error || action.error}</Alert>
      <button className="btn-light" onClick={() => action.run('/notifications/read-all', { method: 'PUT' })}>Mark all as read</button>
      <Table rows={data} columns={[
        ['Message', (n) => <span className={n.read ? 'text-slate-500' : 'font-semibold'}>{n.text}</span>],
        ['When', (n) => when(n.createdAt)],
      ]} />
    </Page>
  );
}

export function Reports() {
  const { data, error } = useData('/reports');

  // fetch (not a plain link) so the login token is sent with the request
  async function download() {
    const res = await fetch('/api/reports/csv', { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) return alert('Download failed');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = 'staffsync-report.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <Page title="HR reports">
      <Alert>{error}</Alert>
      <button className="btn" onClick={download}>Download CSV</button>
      <div className="grid gap-4 lg:grid-cols-2">
        {Object.entries(data ?? {}).map(([title, rows]) => {
          const max = Math.max(1, ...rows.map((r) => r.total));
          return (
            <section key={title} className="card">
              <h2 className="mb-3 font-semibold">{title}</h2>
              {!rows.length && <p className="text-sm text-slate-500">No data yet.</p>}
              {rows.map((r) => (
                <div key={r.label} className="mb-2 text-sm">
                  <div className="flex justify-between capitalize"><span>{r.label}</span><span>{r.total.toLocaleString('en-IN')}</span></div>
                  <div className="h-2 rounded bg-slate-100">
                    <div className="h-2 rounded bg-indigo-500" style={{ width: `${(r.total / max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </Page>
  );
}
