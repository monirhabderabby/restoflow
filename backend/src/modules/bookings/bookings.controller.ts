import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { parseObjectId } from '../../lib/objectId.js';
import type {
  CancelBookingInput,
  CreateBookingInput,
  ListBookingsQuery,
  UpdateBookingInput,
} from './bookings.schemas.js';
import * as service from './bookings.service.js';

export async function create(req: Request, res: Response): Promise<void> {
  const data = await service.createBooking(
    getCtx(req),
    parseObjectId(req.params.branchId),
    req.body as CreateBookingInput,
  );
  res.status(201).json({ data });
}

export async function list(req: Request, res: Response): Promise<void> {
  const data = await service.listBookings(
    getCtx(req),
    parseObjectId(req.params.branchId),
    req.query as unknown as ListBookingsQuery,
  );
  res.json({ data });
}

export async function get(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.getBooking(getCtx(req), parseObjectId(req.params.id)) });
}

export async function update(req: Request, res: Response): Promise<void> {
  const data = await service.updateBooking(
    getCtx(req),
    parseObjectId(req.params.id),
    req.body as UpdateBookingInput,
  );
  res.json({ data });
}

export async function seat(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.seatBooking(getCtx(req), parseObjectId(req.params.id)) });
}

export async function complete(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.completeBooking(getCtx(req), parseObjectId(req.params.id)) });
}

export async function cancel(req: Request, res: Response): Promise<void> {
  const data = await service.cancelBooking(
    getCtx(req),
    parseObjectId(req.params.id),
    req.body as CancelBookingInput,
  );
  res.json({ data });
}
