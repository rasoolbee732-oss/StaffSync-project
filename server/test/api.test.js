// End-to-end API tests. Uses TEST_MONGO_URI if set, otherwise an in-memory MongoDB.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
const { app } = await import('../src/app.js');
const { User } = await import('../src/models.js');

let server, mongo, base;
const tokens = {};
const ids = {};

async function call(method, path, who, body) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${tokens[who]}` }) },
    body: body && JSON.stringify(body),
  });
  const raw = await res.text();
  return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw };
}

before(async () => {
  let uri = process.env.TEST_MONGO_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    mongo = await MongoMemoryServer.create();
    uri = mongo.getUri();
  }
  await mongoose.connect(uri, { dbName: 'staffsync_test' });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;

  const password = await bcrypt.hash('Password@123', 4);
  for (const role of ['admin', 'hr', 'manager', 'employee']) {
    const user = await User.create({ name: role, role, email: `${role}@t.test`, password });
    ids[role] = user.id;
    tokens[role] = (await call('POST', '/auth/login', null, { email: user.email, password: 'Password@123' })).body.token;
  }
  await User.findByIdAndUpdate(ids.employee, { manager: ids.manager });
});

after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

test('registration cannot choose a role and never returns the password', async () => {
  const res = await call('POST', '/auth/register', null,
    { name: 'New', email: 'new@t.test', password: 'Password@123', role: 'admin' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'employee');
  assert.equal(res.body.user.password, undefined);
});

test('login rejects wrong passwords and query operators', async () => {
  assert.equal((await call('POST', '/auth/login', null, { email: 'admin@t.test', password: 'nope' })).status, 401);
  assert.equal((await call('POST', '/auth/login', null, { email: { $ne: null }, password: 'x' })).status, 401);
});

test('role based access is enforced', async () => {
  assert.equal((await call('GET', '/users')).status, 401);
  assert.equal((await call('GET', '/users', 'employee')).status, 403);
  assert.equal((await call('GET', '/reports', 'manager')).status, 403);
  assert.equal((await call('GET', '/users', 'hr')).status, 200);
  assert.equal((await call('PUT', `/users/${ids.admin}`, 'hr', { name: 'x' })).status, 403);
});

test('attendance allows one check-in and one check-out a day', async () => {
  assert.equal((await call('POST', '/attendance/check-out', 'employee')).status, 400);
  assert.equal((await call('POST', '/attendance/check-in', 'employee')).status, 201);
  assert.equal((await call('POST', '/attendance/check-in', 'employee')).status, 409);
  assert.equal((await call('POST', '/attendance/check-out', 'employee')).status, 200);
});

test('leave workflow: apply, overlap, approve once, notify', async () => {
  const request = { type: 'casual', from: '2027-01-10', to: '2027-01-12', reason: 'Family' };
  const leave = await call('POST', '/leaves', 'employee', request);
  assert.equal(leave.status, 201);
  assert.equal(leave.body.days, 3);
  assert.equal((await call('POST', '/leaves', 'employee', request)).status, 409);
  const review = `/leaves/${leave.body._id}/review`;
  assert.equal((await call('PUT', review, 'employee', { status: 'approved' })).status, 403);
  assert.equal((await call('PUT', review, 'manager', { status: 'approved' })).status, 200);
  assert.equal((await call('PUT', review, 'hr', { status: 'rejected' })).status, 409);
  const notes = await call('GET', '/notifications', 'employee');
  assert.ok(notes.body.some((n) => n.text.includes('approved')));
});

test('managers act only on their own team', async () => {
  const shift = { date: '2027-01-05', start: '09:00', end: '18:00', title: 'Day' };
  assert.equal((await call('POST', '/shifts', 'manager', { ...shift, user: ids.employee })).status, 201);
  assert.equal((await call('POST', '/shifts', 'manager', { ...shift, user: ids.hr })).status, 403);
  assert.equal((await call('POST', '/performance', 'manager',
    { user: ids.employee, period: 'Q4 2026', rating: 4 })).status, 201);
});

test('payroll: net is computed and employees see only their own', async () => {
  const pay = { user: ids.employee, month: '2026-11', basic: 30000, allowances: 5000, deductions: 2000 };
  const res = await call('POST', '/payroll', 'hr', pay);
  assert.equal(res.body.net, 33000);
  assert.equal((await call('POST', '/payroll', 'hr', pay)).status, 409);
  assert.equal((await call('POST', '/payroll', 'hr', { ...pay, user: ids.hr })).status, 403);
  assert.equal((await call('GET', '/payroll', 'manager')).body.length, 0);
  assert.equal((await call('GET', '/payroll', 'employee')).body.length, 1);
});

test('departments, directory, dashboards and reports respond', async () => {
  const dept = await call('POST', '/departments', 'hr', { name: 'Sales' });
  assert.equal(dept.status, 201);
  await call('PUT', `/users/${ids.employee}`, 'hr', { department: dept.body._id });
  assert.equal((await call('DELETE', `/departments/${dept.body._id}`, 'hr')).status, 409);
  assert.equal((await call('GET', '/users/directory?search=emp', 'employee')).body.length, 1);
  for (const who of ['admin', 'hr', 'manager', 'employee'])
    assert.equal((await call('GET', '/dashboard', who)).status, 200);
  assert.match((await call('GET', '/reports/csv', 'admin')).body, /Headcount by department/);
});

test('a deactivated user is locked out at once', async () => {
  await call('PUT', `/users/${ids.employee}`, 'admin', { active: false });
  assert.equal((await call('GET', '/auth/me', 'employee')).status, 401);
});
