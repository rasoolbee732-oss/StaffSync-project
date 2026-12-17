// Announcements, notifications, dashboard, reports and external APIs
import { Router } from 'express';
import { User, Department, Attendance, Leave, Payroll, Shift, Announcement, Notification } from '../models.js';
import { auth, allow, pick, fail, validId, scope, notify, today } from '../utils.js';

const router = () => Router().use(auth);

export const announcements = router();
announcements.get('/', async (req, res) =>
  res.json(await Announcement.find().populate('by', 'name').sort('-createdAt').limit(50)));

announcements.post('/', allow('admin', 'hr', 'manager'), async (req, res) => {
  const item = await Announcement.create({ ...pick(req.body, ['title', 'body']), by: req.user._id });
  const others = await User.find({ active: true, _id: { $ne: req.user._id } }).distinct('_id');
  await notify(others, `New announcement: ${item.title}`);
  res.status(201).json(item);
});

announcements.delete('/:id', allow('admin', 'hr'), async (req, res) => {
  await Announcement.findByIdAndDelete(validId(req.params.id));
  res.status(204).end();
});

export const notifications = router();
notifications.get('/', async (req, res) =>
  res.json(await Notification.find({ user: req.user._id }).sort('-createdAt').limit(50)));
notifications.put('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.status(204).end();
});

export const dashboard = router();
dashboard.get('/', async (req, res) => {
  const date = today();
  const mine = { user: req.user._id };
  const unread = Notification.countDocuments({ ...mine, read: false });
  let cards;
  if (req.user.role === 'employee') {
    const [record, pending, shift, n] = await Promise.all([
      Attendance.findOne({ ...mine, date }),
      Leave.countDocuments({ ...mine, status: 'pending' }),
      Shift.findOne({ ...mine, date: { $gte: date } }).sort('date'),
      unread,
    ]);
    cards = {
      'Today': record ? (record.checkOut ? 'Checked out' : 'Checked in') : 'Not checked in',
      'Pending leaves': pending,
      'Next shift': shift ? `${shift.date} ${shift.start}` : 'None',
      'Unread notifications': n,
    };
  } else {
    const within = await scope(req.user);
    const team = req.user.role === 'manager' ? { manager: req.user._id, active: true } : { active: true };
    const [people, present, pending, extra, n] = await Promise.all([
      User.countDocuments(team),
      Attendance.countDocuments({ ...within, date }),
      Leave.countDocuments({ ...within, status: 'pending' }),
      req.user.role === 'manager' ? Shift.countDocuments({ ...within, date }) : Department.countDocuments(),
      unread,
    ]);
    cards = {
      [req.user.role === 'manager' ? 'Team members' : 'Active users']: people,
      'Checked in today': present,
      'Pending leaves': pending,
      [req.user.role === 'manager' ? 'Shifts today' : 'Departments']: extra,
      'Unread notifications': n,
    };
  }
  res.json({ date, cards });
});

export const reports = router();
reports.use(allow('admin', 'hr'));

async function summary() {
  const count = (Model, field, match = {}) =>
    Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, total: { $sum: 1 } } }]);
  const [departments, byDept, byRole, leaveStatus, attendanceToday, payrollByMonth] = await Promise.all([
    Department.find(),
    count(User, 'department', { active: true }),
    count(User, 'role', { active: true }),
    count(Leave, 'status'),
    count(Attendance, 'status', { date: today() }),
    Payroll.aggregate([{ $group: { _id: '$month', total: { $sum: '$net' } } }, { $sort: { _id: -1 } }, { $limit: 12 }]),
  ]);
  const names = new Map(departments.map((d) => [d.id, d.name]));
  const rows = (items, label = (id) => id) => items.map((i) => ({ label: label(i._id), total: i.total }));
  return {
    'Headcount by department': rows(byDept, (id) => names.get(String(id)) ?? 'Unassigned'),
    'Users by role': rows(byRole),
    'Leave requests by status': rows(leaveStatus),
    'Attendance today': rows(attendanceToday),
    'Payroll total by month (INR)': rows(payrollByMonth),
  };
}

reports.get('/', async (req, res) => res.json(await summary()));
reports.get('/csv', async (req, res) => {
  // A leading quote stops spreadsheet programs from running a cell as a formula
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = Object.entries(await summary())
    .flatMap(([report, rows]) => rows.map((r) => [report, r.label, r.total].map(cell).join(',')));
  res.type('text/csv').attachment('staffsync-report.csv').send(['Report,Label,Total', ...lines].join('\n'));
});

// ---- External APIs, proxied by the server with a one-hour cache
const cache = new Map();
async function cached(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 36e5) return hit.data;
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`External API returned ${response.status}`);
  const data = await response.json();
  cache.set(url, { at: Date.now(), data });
  return data;
}

export const external = router();

external.get('/holidays', async (req, res) => {
  const year = today().slice(0, 4);
  const country = process.env.HOLIDAY_COUNTRY || 'IN';
  try {
    const data = await cached(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`);
    res.json({ source: 'Nager.Date', holidays: data.map((h) => ({ date: h.date, name: h.name })) });
  } catch {
    // Used when the API is unreachable or has no data for the country
    const fixed = country === 'IN'
      ? [['01-26', 'Republic Day'], ['08-15', 'Independence Day'], ['10-02', 'Gandhi Jayanti']] : [];
    res.json({
      source: 'Built-in list (fixed national holidays only)',
      holidays: fixed.map(([d, name]) => ({ date: `${year}-${d}`, name })),
    });
  }
});

external.get('/quote', async (req, res) => {
  try {
    const [q] = await cached('https://zenquotes.io/api/today');
    res.json({ text: q.q, author: q.a, source: 'ZenQuotes' });
  } catch {
    res.json({ text: 'Good teams are built one helpful day at a time.', author: 'StaffSync', source: 'Offline' });
  }
});

external.get('/convert', async (req, res) => {
  const amount = Number(req.query.amount);
  const to = String(req.query.to ?? 'USD').toUpperCase();
  if (!(amount >= 0) || !/^[A-Z]{3}$/.test(to)) fail(400, 'Enter a valid amount and currency code');
  let data;
  try {
    data = await cached('https://open.er-api.com/v6/latest/INR');
  } catch {
    fail(502, 'Currency service is unavailable right now');
  }
  if (!data.rates?.[to]) fail(400, 'Unsupported currency');
  res.json({ amount, from: 'INR', to, result: Math.round(amount * data.rates[to] * 100) / 100, source: 'open.er-api.com' });
});
