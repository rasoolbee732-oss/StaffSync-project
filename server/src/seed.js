// Creates demo accounts. Run with --reset to wipe the database first.
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Department, Announcement } from './models.js';

await mongoose.connect(process.env.MONGO_URI);
if (process.argv.includes('--reset')) await mongoose.connection.dropDatabase();
if (await User.exists({})) {
  console.log('Database already has users. Use "npm run seed -- --reset" to start again.');
  await mongoose.disconnect();
  process.exit(0);
}
await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

const password = await bcrypt.hash('Password@123', 10);
const [hrDept, engineering] = await Department.create([
  { name: 'Human Resources', description: 'People operations' },
  { name: 'Engineering', description: 'Product development' },
]);
const add = (name, role, extra) =>
  User.create({ name, role, email: `${role}@staffsync.test`, password, ...extra });

const admin = await add('Asha Admin', 'admin', { designation: 'System Administrator' });
await add('Hari HR', 'hr', { department: hrDept._id, designation: 'HR Executive' });
const manager = await add('Meena Manager', 'manager', { department: engineering._id, designation: 'Team Lead' });
await add('Esha Employee', 'employee', { department: engineering._id, manager: manager._id, designation: 'Developer' });
await Announcement.create({ title: 'Welcome to StaffSync', body: 'Check in daily from the Attendance page.', by: admin._id });

console.log('Demo accounts (password Password@123): admin@, hr@, manager@, employee@ staffsync.test');
await mongoose.disconnect();
