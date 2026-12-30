import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

function isValidSupabaseUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isUnsafePrivateKey(token: string): boolean {
  if (!token) return false;
  if (token.startsWith('sb_secret_')) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(
      Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    );
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

function resolvePublicSupabaseConfig(): {
  configured: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
} {
  const urlCandidates = [
    process.env.VITE_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_URL,
  ];
  const rawUrl =
    urlCandidates
      .map((v) => (v || '').trim())
      .find((v) => isValidSupabaseUrl(v)) || '';

  const keyCandidates = [
    process.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
    process.env.SUPABASE_ANON_KEY,
  ];
  const rawKey =
    keyCandidates
      .map((v) => (v || '').trim())
      .find((v) => Boolean(v) && !isUnsafePrivateKey(v)) || '';

  if (!rawUrl || !rawKey) {
    return {
      configured: false,
      supabaseUrl: null,
      supabaseAnonKey: null,
    };
  }

  return {
    configured: true,
    supabaseUrl: rawUrl,
    supabaseAnonKey: rawKey,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public runtime configuration endpoint: reads Publish → Secrets / env vars safely.
  // Exposes ONLY the validated public Supabase URL and anon/publishable key.
  app.get('/api/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(resolvePublicSupabaseConfig());
  });

  // Reject unknown /api/* routes cleanly as JSON (never fall through to SPA index.html)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      plugins: [
        {
          name: 'disable-hmr-client-connect',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('/vite/dist/client/client.mjs')) {
              return {
                code: code.replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled behind preview proxy */'
                ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        // Disable HMR & WS in middleware mode so Vite neither binds port 24678
        // nor emits a failing WebSocket connection in the preview browser.
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');

    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
    }

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (!fs.existsSync(indexHtml)) {
        res.status(503).send('App build not found. Run npm run build first.');
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Vizinhô server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Vizinhô server:', err);
  process.exit(1);
});
