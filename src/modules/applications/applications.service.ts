import type { ApplicationStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import {
  removePhotoFromStorage,
  uploadPhotoToStorage,
} from '../../services/storage.service';
import { AppError } from '../../utils/app-error';
import type { AuthTokenPayload } from '../../utils/jwt';
import type {
  CreateApplicationInput,
  ListApplicationsQuery,
  UpdateApplicationInput,
  UpdateStatusInput,
} from './applications.schema';

const applicationSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  pictureUrl: true,
  status: true,
  agentId: true,
  createdAt: true,
  updatedAt: true,
  agent: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

const applicationDetailSelect = {
  ...applicationSelect,
  statusHistory: {
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      note: true,
      createdAt: true,
      changedBy: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
  },
} as const;

export interface ApplicationStats {
  total: number;
  pending: number;
  underReview: number;
  accepted: number;
  rejected: number;
}

async function getScopedStats(baseWhere: Prisma.ApplicationWhereInput): Promise<ApplicationStats> {
  const grouped = await prisma.application.groupBy({
    by: ['status'],
    where: baseWhere,
    _count: { _all: true },
  });

  const stats: ApplicationStats = {
    total: 0,
    pending: 0,
    underReview: 0,
    accepted: 0,
    rejected: 0,
  };

  for (const row of grouped) {
    const count = row._count._all;
    stats.total += count;
    if (row.status === 'PENDING') stats.pending = count;
    if (row.status === 'UNDER_REVIEW') stats.underReview = count;
    if (row.status === 'ACCEPTED') stats.accepted = count;
    if (row.status === 'REJECTED') stats.rejected = count;
  }

  return stats;
}

export async function listApplications(
  user: AuthTokenPayload,
  query: ListApplicationsQuery
) {
  const baseScope: Prisma.ApplicationWhereInput =
    user.role === 'AGENT' ? { agentId: user.sub } : {};

  const where: Prisma.ApplicationWhereInput = { ...baseScope };

  if (query.status) {
    where.status = query.status;
  }

  if (user.role === 'UNIVERSITY' && query.agentId) {
    where.agentId = query.agentId;
  }

  if (query.search) {
    const q = query.search;
    const searchConditions: Prisma.ApplicationWhereInput[] = [
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
    ];

    if (user.role === 'UNIVERSITY') {
      searchConditions.push({
        agent: {
          name: { contains: q, mode: 'insensitive' },
        },
      });
    }

    where.OR = searchConditions;
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total, stats, agents] = await Promise.all([
    prisma.application.findMany({
      where,
      select: applicationSelect,
      orderBy: { [query.sortBy]: query.sortOrder },
      skip,
      take: query.limit,
    }),
    prisma.application.count({ where }),
    getScopedStats(baseScope),
    user.role === 'UNIVERSITY'
      ? prisma.user.findMany({
          where: { role: 'AGENT' },
          select: { id: true, name: true, email: true },
          orderBy: { name: 'asc' },
        })
      : Promise.resolve([]),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
    stats,
    agents,
  };
}

export async function getApplicationById(user: AuthTokenPayload, id: string) {
  const application = await prisma.application.findUnique({
    where: { id },
    select: applicationDetailSelect,
  });

  if (!application) {
    throw AppError.notFound('Student application not found.');
  }

  if (user.role === 'AGENT' && application.agentId !== user.sub) {
    throw AppError.forbidden('You can only view applications submitted by your account.');
  }

  return application;
}

export async function createApplication(
  user: AuthTokenPayload,
  input: CreateApplicationInput,
  file?: Express.Multer.File
) {
  if (!file) {
    throw AppError.badRequest('A student picture is required.');
  }

  const uploaded = await uploadPhotoToStorage(file, `agents/${user.sub}`);

  try {
    const application = await prisma.$transaction(async (tx) => {
      return tx.application.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          phone: input.phone,
          pictureUrl: uploaded.url,
          status: 'PENDING',
          agentId: user.sub,
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: 'PENDING',
              note: 'Application submitted by agent.',
              changedById: user.sub,
            },
          },
        },
        select: applicationDetailSelect,
      });
    });

    return application;
  } catch (err) {
    await removePhotoFromStorage(uploaded.url);
    throw err;
  }
}

export async function updateApplication(
  user: AuthTokenPayload,
  id: string,
  input: UpdateApplicationInput,
  file?: Express.Multer.File
) {
  const existing = await prisma.application.findUnique({
    where: { id },
    select: { id: true, agentId: true, pictureUrl: true, status: true },
  });

  if (!existing) {
    throw AppError.notFound('Student application not found.');
  }

  if (existing.agentId !== user.sub) {
    throw AppError.forbidden('You can only edit applications submitted by your account.');
  }

  if (existing.status === 'ACCEPTED' || existing.status === 'REJECTED') {
    throw AppError.badRequest(
      `This application has already been ${existing.status.toLowerCase()} and can no longer be edited.`
    );
  }

  let newPictureUrl: string | undefined;
  if (file) {
    const uploaded = await uploadPhotoToStorage(file, `agents/${user.sub}`);
    newPictureUrl = uploaded.url;
  }

  const data: Prisma.ApplicationUpdateInput = {
    ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
    ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(newPictureUrl ? { pictureUrl: newPictureUrl } : {}),
  };

  if (Object.keys(data).length === 0) {
    throw AppError.badRequest('No valid changes provided to update.');
  }

  try {
    const updated = await prisma.application.update({
      where: { id },
      data,
      select: applicationDetailSelect,
    });

    if (newPictureUrl && existing.pictureUrl !== newPictureUrl) {
      await removePhotoFromStorage(existing.pictureUrl);
    }

    return updated;
  } catch (err) {
    if (newPictureUrl) {
      await removePhotoFromStorage(newPictureUrl);
    }
    throw err;
  }
}

export async function updateApplicationStatus(
  user: AuthTokenPayload,
  id: string,
  input: UpdateStatusInput
) {
  const existing = await prisma.application.findUnique({
    where: { id },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw AppError.notFound('Student application not found.');
  }

  const previousStatus: ApplicationStatus = existing.status;

  if (previousStatus === input.status && !input.note) {
    return getApplicationById(user, id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.statusHistory.create({
      data: {
        applicationId: id,
        fromStatus: previousStatus,
        toStatus: input.status,
        note: input.note?.trim() || `Status changed from ${previousStatus} to ${input.status}.`,
        changedById: user.sub,
      },
    });

    return tx.application.update({
      where: { id },
      data: { status: input.status },
      select: applicationDetailSelect,
    });
  });

  return updated;
}

export async function deleteApplication(user: AuthTokenPayload, id: string): Promise<void> {
  const existing = await prisma.application.findUnique({
    where: { id },
    select: { id: true, agentId: true, pictureUrl: true, status: true },
  });

  if (!existing) {
    throw AppError.notFound('Student application not found.');
  }

  if (existing.agentId !== user.sub) {
    throw AppError.forbidden('You can only delete applications submitted by your account.');
  }

  if (existing.status === 'ACCEPTED' || existing.status === 'REJECTED') {
    throw AppError.badRequest(
      `This application has already been ${existing.status.toLowerCase()} and can no longer be deleted.`
    );
  }

  await prisma.application.delete({ where: { id } });
  await removePhotoFromStorage(existing.pictureUrl);
}
