// Attendance, leave, payroll, shifts and performance
import { Router } from 'express';
import { Attendance, Leave, Payroll, Shift, Review, User } from '../models.js';
import { auth, allow, pick, fail, validId, scope, assertCanManage, notify, today, isDate } from '../utils.js';

const router = () => Router().use(auth);
const list = (Model, sort) => async (req, res) =>
  res.json(await Model.find(await scope(req.user)).populate('user', 'name').sort(sort).limit(200));

// ---- Attendance
export const attendance = router();
attendance.get('/', list(Attendance, '-date'));

attendance.post('/check-in', async (req, res) => {
  const date = today();
  if (await Attendance.exists({ user: req.user._id, date })) fail(409, 'You already checked in today');
  res.status(201).json(await Attendance.create({ user: req.user._id, date, checkIn: new Date() }));
});

attendance.post('/check-out', async (req, res) => {
  const record = await Attendance.findOne({ user: req.user._id, date: today() });
  if (!record) fail(400, 'Check in first');
  if (record.checkOut) fail(409, 'You already checked out today');
  record.checkOut = new Date();
  record.hours = Math.round(((record.checkOut - record.checkIn) / 36e5) * 100) / 100;
  record.status = record.hours < 4 ? 'half-day' : 'present';
  res.json(await record.save());
});

// ---- Leave
export const leaves = router();
leaves.get('/', list(Leave, '-createdAt'));

leaves.post('/', async (req, res) => {
  const data = pick(req.body, ['type', 'from', 'to', 'reason']);
  if (!isDate(data.from) || !isDate(data.to) || data.to < data.from) fail(400, 'Enter a valid date range');
  const days = (Date.parse(data.to) - Date.parse(data.from)) / 864e5 + 1;
  if (days > 90) fail(400, 'A single request cannot exceed 90 days');
  const overlap = await Leave.exists({
    user: req.user._id, status: { $in: ['pending', 'approved'] }, from: { $lte: data.to }, to: { $gte: data.from },
  });
  if (overlap) fail(409, 'You already have leave for some of these dates');
  const leave = await Leave.create({ ...data, days, user: req.user._id });
  const reviewers = req.user.manager
    ? [req.user.manager]
    : await User.find({ role: { $in: ['hr', 'admin'] }, _id: { $ne: req.user._id }, active: true }).distinct('_id');
  await notify(reviewers, `${req.user.name} requested leave from ${data.from} to ${data.to}`);
  res.status(201).json(leave);
});

leaves.put('/:id/review', allow('admin', 'hr', 'manager'), async (req, res) => {
  const { status } = req.body ?? {};
  if (!['approved', 'rejected'].includes(status)) fail(400, 'Status must be approved or rejected');
  const leave = await Leave.findById(validId(req.params.id));
  if (!leave) fail(404, 'Leave request not found');
  await assertCanManage(req.user, leave.user);
  // Filtering on "pending" stops two reviewers from deciding the same request
  const updated = await Leave.findOneAndUpdate({ _id: leave._id, status: 'pending' },
    { status, reviewedBy: req.user._id, ...pick(req.body, ['comment']) },
    { returnDocument: 'after', runValidators: true });
  if (!updated) fail(409, 'This request is no longer pending');
  await notify([leave.user], `Your leave from ${leave.from} to ${leave.to} was ${status}`);
  res.json(updated);
});

leaves.put('/:id/cancel', async (req, res) => {
  const updated = await Leave.findOneAndUpdate(
    { _id: validId(req.params.id), user: req.user._id, status: 'pending' },
    { status: 'cancelled' }, { returnDocument: 'after' });
  if (!updated) fail(409, 'Only your own pending requests can be cancelled');
  res.json(updated);
});

// ---- Payroll: HR/admin manage, everyone else sees only their own
export const payroll = router();
payroll.get('/', async (req, res) => {
  const filter = ['admin', 'hr'].includes(req.user.role) ? {} : { user: req.user._id };
  res.json(await Payroll.find(filter).populate('user', 'name').sort('-month').limit(500));
});

payroll.post('/', allow('admin', 'hr'), async (req, res) => {
  const data = pick(req.body, ['user', 'month', 'basic', 'allowances', 'deductions']);
  const target = await assertCanManage(req.user, data.user);
  const net = Number(data.basic) + Number(data.allowances || 0) - Number(data.deductions || 0);
  if (!(net >= 0)) fail(400, 'Deductions cannot exceed salary');
  const record = await Payroll.create({ ...data, net });
  await notify([target._id], `Your salary record for ${record.month} is available`);
  res.status(201).json(record);
});

payroll.put('/:id/paid', allow('admin', 'hr'), async (req, res) => {
  const record = await Payroll.findById(validId(req.params.id));
  if (!record) fail(404, 'Record not found');
  await assertCanManage(req.user, record.user);
  record.status = 'paid';
  res.json(await record.save());
});

// ---- Shifts
export const shifts = router();
shifts.get('/', list(Shift, '-date'));

shifts.post('/', allow('admin', 'hr', 'manager'), async (req, res) => {
  const data = pick(req.body, ['user', 'date', 'start', 'end', 'title']);
  if (!isDate(data.date)) fail(400, 'Enter a valid date');
  const target = await assertCanManage(req.user, data.user);
  const shift = await Shift.create({ ...data, assignedBy: req.user._id });
  await notify([target._id], `New shift on ${shift.date}: ${shift.start} to ${shift.end}`);
  res.status(201).json(shift);
});

shifts.delete('/:id', allow('admin', 'hr', 'manager'), async (req, res) => {
  const shift = await Shift.findById(validId(req.params.id));
  if (!shift) fail(404, 'Shift not found');
  await assertCanManage(req.user, shift.user);
  await shift.deleteOne();
  res.status(204).end();
});

// ---- Performance
export const performance = router();
performance.get('/', list(Review, '-createdAt'));

performance.post('/', allow('admin', 'hr', 'manager'), async (req, res) => {
  const data = pick(req.body, ['user', 'period', 'rating', 'goals', 'comments']);
  const target = await assertCanManage(req.user, data.user);
  const review = await Review.create({ ...data, reviewer: req.user._id });
  await notify([target._id], `A performance review for ${review.period} was added`);
  res.status(201).json(review);
});
