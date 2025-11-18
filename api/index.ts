import express, { type Request, Response, NextFunction } from 'express';
import { registerRoutes } from '../server/routes';

// Create app and register routes for serverless environment
const app = express();

const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:5173'];

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// basic logging for /api routes
app.use((req, res, next) => {
  const start = Date.now();
  const originalJson = res.json;
  let captured: any = undefined;
  res.json = function (body: any) {
    captured = body;
    // @ts-ignore
    return originalJson.apply(this, [body]);
  };
  res.on('finish', () => {
    if (req.path.startsWith('/api')) {
      const dur = Date.now() - start;
      let line = `${req.method} ${req.path} ${res.statusCode} in ${dur}ms`;
      if (captured) line += ` :: ${JSON.stringify(captured)}`;
      console.log(line.length > 200 ? line.slice(0, 199) + '…' : line);
    }
  });
  next();
});

// Register routes
let ready = false;
const readyPromise = (async () => {
  await registerRoutes(app);
  ready = true;
})();

export default async function handler(req: Request, res: Response) {
  await readyPromise;
  // Delegate to express app
  // @ts-ignore - express types allow this usage
  app(req, res, (err?: any) => {
    if (err) {
      const status = err.status || err.statusCode || 500;
      res.status(status).json({ message: err.message || 'Internal Server Error' });
    } else if (!res.headersSent) {
      res.status(404).json({ message: 'Not Found' });
    }
  });
}
