import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { authRoutes, userRoutes, departmentRoutes } from './routes/people.js';
import { attendance, leaves, payroll, shifts, performance } from './routes/work.js';
import { announcements, notifications, dashboard, reports, external } from './routes/info.js';

export const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '50kb' }));

const routes = {
  auth: authRoutes, users: userRoutes, departments: departmentRoutes, attendance, leaves, payroll, shifts,
  performance, announcements, notifications, dashboard, reports, external,
};
for (const [path, handler] of Object.entries(routes)) app.use(`/api/${path}`, handler);

app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ message: 'That record already exists' });
  if (err.name === 'ValidationError' || err.name === 'CastError')
    return res.status(400).json({ message: err.message });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Something went wrong' });
});
