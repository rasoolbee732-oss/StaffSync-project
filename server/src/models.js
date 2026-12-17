import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name, required = false) => ({ type: Schema.Types.ObjectId, ref: name, required });
const text = (max, required = false) => ({ type: String, trim: true, maxlength: max, required });
const day = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ };
const clock = { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ };
const money = { type: Number, min: 0, default: 0 };
const make = (name, fields, ...indexes) => {
  const schema = new Schema(fields, { timestamps: true });
  indexes.forEach(([keys, options]) => schema.index(keys, options));
  return model(name, schema);
};

export const ROLES = ['admin', 'hr', 'manager', 'employee'];

export const User = make('User', {
  name: text(80, true),
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^\S+@\S+\.\S+$/ },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, default: 'employee' },
  active: { type: Boolean, default: true },
  department: ref('Department'),
  manager: ref('User'),
  designation: text(80),
  phone: text(20),
  address: text(200),
  joinDate: { type: Date, default: Date.now },
});

export const Department = make('Department', {
  name: { ...text(60, true), unique: true },
  description: text(300),
});

export const Attendance = make('Attendance', {
  user: ref('User', true),
  date: day,
  checkIn: { type: Date, required: true },
  checkOut: Date,
  hours: Number,
  status: { type: String, enum: ['present', 'half-day'], default: 'present' },
}, [{ user: 1, date: 1 }, { unique: true }]);

export const Leave = make('Leave', {
  user: ref('User', true),
  type: { type: String, enum: ['casual', 'sick', 'earned', 'unpaid'], required: true },
  from: day,
  to: day,
  days: Number,
  reason: text(500, true),
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' },
  reviewedBy: ref('User'),
  comment: text(300),
});

export const Payroll = make('Payroll', {
  user: ref('User', true),
  month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  basic: { ...money, required: true },
  allowances: money,
  deductions: money,
  net: money,
  status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
}, [{ user: 1, month: 1 }, { unique: true }]);

export const Shift = make('Shift', {
  user: ref('User', true),
  date: day,
  start: clock,
  end: clock,
  title: text(60, true),
  assignedBy: ref('User', true),
}, [{ user: 1, date: 1 }, { unique: true }]);

export const Review = make('Review', {
  user: ref('User', true),
  reviewer: ref('User', true),
  period: text(30, true),
  rating: { type: Number, required: true, min: 1, max: 5 },
  goals: text(500),
  comments: text(1000),
});

export const Announcement = make('Announcement', {
  title: text(120, true),
  body: text(2000, true),
  by: ref('User', true),
});

export const Notification = make('Notification', {
  user: ref('User', true),
  text: text(300, true),
  read: { type: Boolean, default: false },
});
