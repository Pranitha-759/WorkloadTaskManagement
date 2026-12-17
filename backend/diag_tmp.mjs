import 'dotenv/config';
import mongoose from 'mongoose';

await mongoose.connect(process.env.MONGODB_URI);
const tasks = await mongoose.connection.db.collection('tasks').find({}).project({ key:1, title:1, status:1, assignee:1, startDate:1, dueDate:1, estimatedHours:1, remainingHours:1 }).sort({ key: 1 }).toArray();
const active = tasks.filter(t => ['todo','in_progress','under_review','blocked'].includes(t.status));
console.log('Total tasks:', tasks.length, 'Active:', active.length, 'Assigned active:', active.filter(t => t.assignee).length);
const byDue = {};
for (const t of active) {
  const k = t.dueDate ? new Date(t.dueDate).toISOString().slice(0,10) : 'none';
  byDue[k] = (byDue[k] || 0) + 1;
}
console.log('Active due dates:', JSON.stringify(byDue));
for (const k of ['WS-157','WS-158','WS-159','WS-102']) {
  const t = tasks.find(x => x.key === k);
  console.log(k, t?.status, 'est=', t?.estimatedHours, 'rem=', t?.remainingHours, 'start=', t?.startDate, 'due=', t?.dueDate, 'assignee=', t?.assignee);
}
await mongoose.disconnect();
