import type { Request, Response } from 'express';
import { AppError } from '../../utils/app-error';
import { asyncHandler } from '../../utils/async-handler';
import type { ListApplicationsQuery } from './applications.schema';
import {
  createApplication,
  deleteApplication,
  getApplicationById,
  listApplications,
  updateApplication,
  updateApplicationStatus,
} from './applications.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw AppError.unauthorized();

  const query = req.query as unknown as ListApplicationsQuery;
  const result = await listApplications(req.user, query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getOne = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw AppError.unauthorized();

  const application = await getApplicationById(req.user, req.params.id);

  res.status(200).json({
    success: true,
    data: { application },
  });
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw AppError.unauthorized();

  const application = await createApplication(req.user, req.body, req.file);

  res.status(201).json({
    success: true,
    data: { application },
  });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw AppError.unauthorized();

  const application = await updateApplication(req.user, req.params.id, req.body, req.file);

  res.status(200).json({
    success: true,
    data: { application },
  });
});

export const changeStatus = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw AppError.unauthorized();

  const application = await updateApplicationStatus(req.user, req.params.id, req.body);

  res.status(200).json({
    success: true,
    data: { application },
  });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw AppError.unauthorized();

  await deleteApplication(req.user, req.params.id);

  res.status(200).json({
    success: true,
    message: 'Application deleted successfully.',
  });
});
