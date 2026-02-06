import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

export interface RequestWithId extends Request {
  requestId?: string;
}

export const requestId = (req: Request, res: Response, next: NextFunction) => {
  const id = req.header('x-request-id') || randomUUID();
  (req as RequestWithId).requestId = id;
  res.setHeader('x-request-id', id);
  next();
};


