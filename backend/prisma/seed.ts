import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await argon2.hash('VoiceFlow123!');
  const user = await prisma.user.upsert({ where: { email: 'kartik@brightdesk.in' }, update: {}, create: { name: 'Kartik Sharma', email: 'kartik@brightdesk.in', passwordHash } });
  const workspace = await prisma.workspace.upsert({
    where: { id: 'brightdesk' }, update: {},
    create: { id: 'brightdesk', name: 'BrightDesk', supportEmail: 'hello@brightdesk.in', members: { create: { userId: user.id, role: 'OWNER' } } },
  });

  // Only create demo agents once (re-running the seed won't duplicate them).
  if ((await prisma.voiceAgent.count({ where: { workspaceId: workspace.id } })) === 0) {
    await prisma.voiceAgent.createMany({ data: [
      { workspaceId: workspace.id, name: 'Payment Reminder', description: 'Friendly overdue-payment follow ups', language: 'Hinglish', voice: 'Riya · Warm',
        welcomeMessage: 'Namaste {{customer}}, main BrightDesk se Riya bol rahi hoon. Aapke pending payment ke baare mein do minute baat kar sakte hain?',
        systemPrompt: 'You are a polite collections assistant. Confirm you are speaking to the right person, explain the outstanding balance and due date, and ask for a realistic payment date. Never threaten or pressure. If they already paid, thank them and end the call.' },
      { workspaceId: workspace.id, name: 'Lead Qualifier', description: 'Qualifies inbound sales enquiries', language: 'English', voice: 'Arjun · Professional',
        welcomeMessage: 'Hello {{customer}}, this is Arjun from BrightDesk. Is this a good time to talk for a minute?',
        systemPrompt: 'Qualify the lead by understanding their need, budget, timeline, and preferred follow-up time.' },
      { workspaceId: workspace.id, name: 'Appointment Reminder', description: 'Confirms and reschedules appointments', language: 'Hindi', voice: 'Neha · Soft', status: 'PAUSED',
        welcomeMessage: 'नमस्ते, मैं BrightDesk से आपके अपॉइंटमेंट की पुष्टि के लिए कॉल कर रही हूँ।',
        systemPrompt: 'Help customers confirm, cancel, or reschedule an appointment clearly and courteously.' },
    ] });
  }

  const day = (n: number) => new Date(Date.now() + n * 864e5);
  const demo = [
    { name: 'Aarav Sharma', phone: '+919876543210', outstandingAmount: 12500, dueDate: day(-3), status: 'OVERDUE' as const },
    { name: 'Priya Kapoor', phone: '+919811122098', outstandingAmount: 8200, dueDate: day(5), status: 'DUE_SOON' as const },
    { name: 'Rohan Mehta', phone: '+919765432109', outstandingAmount: 0, dueDate: null, status: 'PAID' as const },
  ];
  for (const c of demo) {
    await prisma.customer.upsert({ where: { workspaceId_phone: { workspaceId: workspace.id, phone: c.phone } }, update: {}, create: { ...c, workspaceId: workspace.id } });
  }

  console.log('Seeded VoiceFlow backend');
  console.log('Login: kartik@brightdesk.in / VoiceFlow123!');
  console.log('Demo customers have fake numbers — import your own list before calling.');
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
