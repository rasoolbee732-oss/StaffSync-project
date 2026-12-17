import { Alert, Page, useAuth, useData } from '../ui';

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error } = useData('/dashboard');
  const { data: quote } = useData('/external/quote');
  const { data: holidays } = useData('/external/holidays');
  const upcoming = holidays?.holidays.filter((h) => h.date >= (data?.date ?? '')).slice(0, 5);

  return (
    <Page title={`Welcome, ${user.name}`}>
      <Alert>{error}</Alert>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(data?.cards ?? {}).map(([label, value]) => (
          <div key={label} className="card">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {quote && (
          <div className="card">
            <h2 className="mb-2 font-semibold">Quote of the day</h2>
            <blockquote>“{quote.text}”</blockquote>
            <p className="mt-2 text-sm text-slate-500">{quote.author} · {quote.source}</p>
          </div>
        )}
        {holidays && (
          <div className="card">
            <h2 className="mb-2 font-semibold">Upcoming holidays</h2>
            {upcoming.length ? (
              <ul className="text-sm">{upcoming.map((h) => <li key={h.date + h.name}>{h.date} — {h.name}</li>)}</ul>
            ) : <p className="text-sm">No more holidays listed this year.</p>}
            <p className="mt-2 text-xs text-slate-500">{holidays.source}</p>
          </div>
        )}
      </div>
    </Page>
  );
}
