import { IncomingMessage, ServerResponse } from 'http';
import { Socket } from 'net';
import { app } from '../index';

const runRequest = (method: string, url: string) => {
  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    const req = new IncomingMessage(new Socket());
    req.method = method;
    req.url = url;
    req.headers = {};

    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];

    const originalWrite = res.write.bind(res);
    const originalEnd = res.end.bind(res);

    res.write = ((chunk: any) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return originalWrite(chunk);
    }) as any;

    res.end = ((chunk?: any) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      originalEnd(chunk);
      const raw = Buffer.concat(chunks).toString() || '{}';
      let body: any = {};
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
      resolve({ status: res.statusCode || 0, body });
    }) as any;

    const appAny = app as any;
    appAny.handle(req, res, (err: unknown) => {
      if (err) reject(err);
    });
  });
};

describe('API health', () => {
  it('returns ok status', async () => {
    const res = await runRequest('GET', '/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('timestamp');
  });

  it('returns 404 for unknown routes', async () => {
    const res = await runRequest('GET', '/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error.code', 'NOT_FOUND');
  });
});
