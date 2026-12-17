import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User, Notification } from './models.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => {
  throw new HttpError(status, message);
};

export const signToken = (user) => jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '8h' });

// The user is loaded on every request, so role changes and deactivation apply immediately.
export async function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    fail(401, 'Please log in again');
  }
  req.user = await User.findById(payload.id);
  if (!req.user?.active) fail(401, 'Account is not active');
  next();
}

export const allow = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) fail(403, 'You do not have permission to do this');
  next();
};

export const isHr = (user) => ['admin', 'hr'].includes(user.role);

export const validId = (id) => (mongoose.isValidObjectId(id) ? String(id) : fail(400, 'Invalid id'));

/** Copy only the listed fields, and only plain values (blocks mass assignment and query operators). */
export const pick = (body = {}, keys) =>
  Object.fromEntries(keys.filter((k) => body[k] !== undefined && typeof body[k] !== 'object').map((k) => [k, body[k]]));

/** Records this user may see: HR/admin all, manager own team and self, employee self. */
export async function scope(user) {
  if (isHr(user)) return {};
  const team = user.role === 'manager' ? await User.find({ manager: user._id }).distinct('_id') : [];
  return { user: { $in: [user._id, ...team] } };
}

/** HR/admin may act on anyone but themselves; a manager only on direct reports. */
export async function assertCanManage(actor, userId) {
  const target = await User.findById(validId(userId));
  if (!target) fail(404, 'Employee not found');
  if (target.id === actor.id) fail(403, 'You cannot do this for yourself');
  if (!isHr(actor) && String(target.manager) !== actor.id) fail(403, 'This employee is not in your team');
  return target;
}

export const notify = (userIds, text) =>
  Notification.insertMany(userIds.filter(Boolean).map((user) => ({ user, text })));

export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' }).format(new Date());

export const isDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && new Date(`${s}T00:00:00Z`).toJSON()?.startsWith(s);
