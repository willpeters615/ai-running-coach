import { Request, Response, NextFunction } from 'express';
import type { RequestWithId } from './requestId.js';

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const logLevel = res.statusCode >= 400 ? 'warn' : 'info';

    const logData = {
      requestId: (req as RequestWithId).requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('user-agent'),
      ip: req.ip,
      userId: (req as any).user?.id,
    };

    if (logLevel === 'warn') {
      console.warn('Request:', logData);
    } else {
      console.log('Request:', logData);
    }
  });

  next();
};
