import 'dotenv/config';
import mongoose from 'mongoose';

if ((process.env.JWT_SECRET?.length ?? 0) < 32) {
  console.error('Set JWT_SECRET (32+ characters) in server/.env');
  process.exit(1);
}
const { app } = await import('./app.js');
await mongoose.connect(process.env.MONGO_URI);
const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`StaffSync API running on http://localhost:${port}`));
