import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, type ApplicationStatus } from '@prisma/client';

const prisma = new PrismaClient();

function avatarUrl(firstName: string, lastName: string, bg: string): string {
  const name = encodeURIComponent(`${firstName} ${lastName}`);
  return `https://ui-avatars.com/api/?name=${name}&background=${bg}&color=fff&size=256&bold=true&format=png`;
}

async function main() {
  console.log('🌱 Seeding UniBridge database...');

  const universityEmail = process.env.DEMO_UNIVERSITY_EMAIL || 'admissions@unibridge.edu';
  const universityPassword = process.env.DEMO_UNIVERSITY_PASSWORD || 'University123!';
  const agentPassword = process.env.DEMO_AGENT_PASSWORD || 'Agent123!';

  const [universityHash, agentHash] = await Promise.all([
    bcrypt.hash(universityPassword, 10),
    bcrypt.hash(agentPassword, 10),
  ]);

  const university = await prisma.user.upsert({
    where: { email: universityEmail },
    update: { name: 'UniBridge Admissions Office', role: 'UNIVERSITY', passwordHash: universityHash },
    create: {
      name: 'UniBridge Admissions Office',
      email: universityEmail,
      passwordHash: universityHash,
      role: 'UNIVERSITY',
    },
  });

  const agentOne = await prisma.user.upsert({
    where: { email: 'sara.khan@globaledu.com' },
    update: { name: 'Sara Khan (GlobalEdu)', role: 'AGENT', passwordHash: agentHash },
    create: {
      name: 'Sara Khan (GlobalEdu)',
      email: 'sara.khan@globaledu.com',
      passwordHash: agentHash,
      role: 'AGENT',
    },
  });

  const agentTwo = await prisma.user.upsert({
    where: { email: 'omar.ali@horizonpath.com' },
    update: { name: 'Omar Ali (HorizonPath)', role: 'AGENT', passwordHash: agentHash },
    create: {
      name: 'Omar Ali (HorizonPath)',
      email: 'omar.ali@horizonpath.com',
      passwordHash: agentHash,
      role: 'AGENT',
    },
  });

  const existingCount = await prisma.application.count();
  if (existingCount > 0) {
    console.log(`ℹ️ Database already contains ${existingCount} applications — skipping sample inserts.`);
    return;
  }

  const samples: Array<{
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    bg: string;
    status: ApplicationStatus;
    agentId: string;
    note?: string;
    daysAgo: number;
  }> = [
    {
      firstName: 'Ayesha',
      lastName: 'Malik',
      email: 'ayesha.malik@student.edu',
      phone: '+92 300 5550101',
      bg: '4F46E5',
      status: 'ACCEPTED',
      agentId: agentOne.id,
      note: 'All academic documents verified. Conditional offer letter approved.',
      daysAgo: 9,
    },
    {
      firstName: 'Hamza',
      lastName: 'Tariq',
      email: 'hamza.tariq@student.edu',
      phone: '+92 321 5550142',
      bg: '0284C7',
      status: 'UNDER_REVIEW',
      agentId: agentOne.id,
      note: 'Forwarded to Computer Science faculty committee for evaluation.',
      daysAgo: 6,
    },
    {
      firstName: 'Zainab',
      lastName: 'Hussain',
      email: 'zainab.h@student.edu',
      phone: '+92 333 5550188',
      bg: 'D97706',
      status: 'PENDING',
      agentId: agentOne.id,
      daysAgo: 2,
    },
    {
      firstName: 'Bilal',
      lastName: 'Qureshi',
      email: 'bilal.q@student.edu',
      phone: '+92 345 5550129',
      bg: 'E11D48',
      status: 'REJECTED',
      agentId: agentOne.id,
      note: 'Minimum English proficiency requirement not met for Fall intake.',
      daysAgo: 12,
    },
    {
      firstName: 'Fatima',
      lastName: 'Noor',
      email: 'fatima.noor@student.edu',
      phone: '+44 7700 900412',
      bg: '059669',
      status: 'ACCEPTED',
      agentId: agentTwo.id,
      note: 'Strong GPA and recommendation letters. Scholarship review initiated.',
      daysAgo: 8,
    },
    {
      firstName: 'Daniel',
      lastName: 'Raza',
      email: 'daniel.raza@student.edu',
      phone: '+44 7700 900831',
      bg: '4F46E5',
      status: 'UNDER_REVIEW',
      agentId: agentTwo.id,
      note: 'Interview scheduled with admissions coordinator.',
      daysAgo: 5,
    },
    {
      firstName: 'Hira',
      lastName: 'Siddiqui',
      email: 'hira.siddiqui@student.edu',
      phone: '+92 301 5550195',
      bg: '7C3AED',
      status: 'PENDING',
      agentId: agentTwo.id,
      daysAgo: 1,
    },
    {
      firstName: 'Usman',
      lastName: 'Chaudhry',
      email: 'usman.c@student.edu',
      phone: '+92 312 5550174',
      bg: '0D9488',
      status: 'PENDING',
      agentId: agentTwo.id,
      daysAgo: 3,
    },
  ];

  for (const sample of samples) {
    const createdAt = new Date(Date.now() - sample.daysAgo * 24 * 60 * 60 * 1000);
    const historyEntries: Array<{
      fromStatus: ApplicationStatus | null;
      toStatus: ApplicationStatus;
      note: string;
      changedById: string;
      createdAt: Date;
    }> = [
      {
        fromStatus: null,
        toStatus: 'PENDING',
        note: 'Application submitted by agent.',
        changedById: sample.agentId,
        createdAt,
      },
    ];

    if (sample.status !== 'PENDING') {
      const reviewDate = new Date(createdAt.getTime() + 12 * 60 * 60 * 1000);
      historyEntries.push({
        fromStatus: 'PENDING',
        toStatus: sample.status === 'UNDER_REVIEW' ? 'UNDER_REVIEW' : 'UNDER_REVIEW',
        note: 'Initial screening started by admissions office.',
        changedById: university.id,
        createdAt: reviewDate,
      });

      if (sample.status === 'ACCEPTED' || sample.status === 'REJECTED') {
        historyEntries.push({
          fromStatus: 'UNDER_REVIEW',
          toStatus: sample.status,
          note: sample.note ?? `Decision updated to ${sample.status}.`,
          changedById: university.id,
          createdAt: new Date(reviewDate.getTime() + 24 * 60 * 60 * 1000),
        });
      }
    }

    await prisma.application.create({
      data: {
        firstName: sample.firstName,
        lastName: sample.lastName,
        email: sample.email,
        phone: sample.phone,
        pictureUrl: avatarUrl(sample.firstName, sample.lastName, sample.bg),
        status: sample.status,
        agentId: sample.agentId,
        createdAt,
        statusHistory: {
          create: historyEntries,
        },
      },
    });
  }

  console.log('✅ Seed complete!');
  console.log(`   University: ${universityEmail} / ${universityPassword}`);
  console.log(`   Agent 1:    sara.khan@globaledu.com / ${agentPassword}`);
  console.log(`   Agent 2:    omar.ali@horizonpath.com / ${agentPassword}`);
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
