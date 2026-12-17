// Auth, profile, employee directory, user management and departments
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { User, Department, ROLES } from '../models.js';
import { auth, allow, pick, fail, signToken, validId } from '../utils.js';

const hash = (password) => {
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72)
    fail(400, 'Password must be 8 to 72 characters');
  return bcrypt.hash(password, 10);
};
const publicUser = (u) => {
  const { password, ...rest } = u.toObject();
  return rest;
};

export const authRoutes = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, message: { message: 'Too many attempts, try later' } });

authRoutes.post('/register', limiter, async (req, res) => {
  // Self-registration always creates an employee. Only an admin can grant other roles.
  const data = pick(req.body, ['name', 'email']);
  const user = await User.create({ ...data, password: await hash(req.body?.password) });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

authRoutes.post('/login', limiter, async (req, res) => {
  const email = String(req.body?.email ?? '').toLowerCase().trim();
  const user = await User.findOne({ email }).select('+password');
  const ok = user && (await bcrypt.compare(String(req.body?.password ?? ''), user.password));
  if (!ok || !user.active) fail(401, 'Invalid email or password');
  res.json({ token: signToken(user), user: publicUser(user) });
});

authRoutes.get('/me', auth, async (req, res) => {
  await req.user.populate([{ path: 'department', select: 'name' }, { path: 'manager', select: 'name' }]);
  res.json(req.user);
});

authRoutes.put('/me', auth, async (req, res) => {
  Object.assign(req.user, pick(req.body, ['name', 'phone', 'address']));
  if (req.body?.password) {
    const current = await User.findById(req.user.id).select('+password');
    if (!(await bcrypt.compare(String(req.body.currentPassword ?? ''), current.password)))
      fail(400, 'Current password is incorrect');
    req.user.password = await hash(req.body.password);
  }
  await req.user.save();
  res.json(publicUser(req.user));
});

export const userRoutes = Router();
userRoutes.use(auth);

// Directory: visible to everyone, limited fields only
userRoutes.get('/directory', async (req, res) => {
  const filter = { active: true };
  const { search, department } = req.query;
  if (search) {
    const safe = String(search).slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = ['name', 'email', 'designation'].map((f) => ({ [f]: new RegExp(safe, 'i') }));
  }
  if (department) filter.department = validId(department);
  res.json(await User.find(filter).select('name email phone designation role department')
    .populate('department', 'name').sort('name'));
});

// Short list for dropdowns: HR/admin get everyone, a manager gets their team
userRoutes.get('/options', allow('admin', 'hr', 'manager'), async (req, res) => {
  const filter = req.user.role === 'manager' ? { manager: req.user._id, active: true } : { active: true };
  res.json(await User.find(filter).select('name role').sort('name'));
});

userRoutes.get('/', allow('admin', 'hr'), async (req, res) => {
  res.json(await User.find().populate('department manager', 'name').sort('name'));
});

const FIELDS = ['name', 'email', 'designation', 'phone', 'address', 'joinDate'];

async function employment(body) {
  const data = pick(body, FIELDS);
  for (const key of ['department', 'manager']) {
    if (body?.[key] !== undefined) data[key] = body[key] ? validId(body[key]) : null;
  }
  if (data.department && !(await Department.exists({ _id: data.department }))) fail(400, 'Unknown department');
  if (data.manager && !(await User.exists({ _id: data.manager, role: { $ne: 'employee' } })))
    fail(400, 'Manager must have the manager, HR or admin role');
  return data;
}

userRoutes.post('/', allow('admin', 'hr'), async (req, res) => {
  const data = await employment(req.body);
  if (req.user.role === 'admin' && ROLES.includes(req.body?.role)) data.role = req.body.role;
  data.password = await hash(req.body?.password);
  res.status(201).json(publicUser(await User.create(data)));
});

userRoutes.put('/:id', allow('admin', 'hr'), async (req, res) => {
  const user = await User.findById(validId(req.params.id));
  if (!user) fail(404, 'User not found');
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && ['admin', 'hr'].includes(user.role) && user.id !== req.user.id)
    fail(403, 'Only an admin can edit HR or admin accounts');
  Object.assign(user, await employment(req.body));
  if (String(user.manager) === user.id) fail(400, 'A user cannot be their own manager');

  if (isAdmin) {
    const { role, active, password } = req.body ?? {};
    if (user.id === req.user.id && ((role && role !== 'admin') || active === false))
      fail(400, 'You cannot demote or deactivate your own account');
    if (ROLES.includes(role)) user.role = role;
    if (typeof active === 'boolean') user.active = active;
    if (password) user.password = await hash(password);
  }
  await user.save();
  if (user.role === 'employee' || !user.active) await User.updateMany({ manager: user._id }, { manager: null });
  res.json(publicUser(user));
});

export const departmentRoutes = Router();
departmentRoutes.use(auth);

departmentRoutes.get('/', async (req, res) => res.json(await Department.find().sort('name')));
departmentRoutes.post('/', allow('admin', 'hr'), async (req, res) =>
  res.status(201).json(await Department.create(pick(req.body, ['name', 'description']))));
departmentRoutes.put('/:id', allow('admin', 'hr'), async (req, res) => {
  const dept = await Department.findByIdAndUpdate(validId(req.params.id), pick(req.body, ['name', 'description']),
    { returnDocument: 'after', runValidators: true });
  if (!dept) fail(404, 'Department not found');
  res.json(dept);
});
departmentRoutes.delete('/:id', allow('admin', 'hr'), async (req, res) => {
  const id = validId(req.params.id);
  if (await User.exists({ department: id })) fail(409, 'Move its employees to another department first');
  await Department.findByIdAndDelete(id);
  res.status(204).end();
});
