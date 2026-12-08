const express = require('express');
const fs = require('fs');
const cors = require('cors');
const path = require('path');
const cookieParser = require('cookie-parser');
const dotenv = require('dotenv');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { verifyControlledPreviewToken } = require('./utils/previewToken');
const analysisRoutes = require('./routes/analysis');
const { router: recommendationsRouter } = require('./routes/recommendations');
const { ensureHistoryColumns } = require('./services/dbService');
const { ensureV2Tables } = require('./services/v2DbService');
const v2AgentRoutes = require('./routes/v2Agent');
const v2SimulationsRoutes = require('./routes/v2Simulations');
const v2OptimizationRoutes = require('./routes/v2Optimization');
const v2ValidationRoutes = require('./routes/v2Validation');
const v2MlRoutes = require('./routes/v2Ml');
const { ORIGINAL_DIR, OPTIMIZED_DIR, STORAGE_OPTIMIZATIONS_ROOT } = require('./services/optimizationService');

dotenv.config({ path: path.join(__dirname, '.env'), override: true });
console.log(
    `[INIT] Active AI_MODEL: ${process.env.AI_MODEL || process.env.GEMINI_MODEL || 'gemini-3-flash-preview'}`
);

const app = express();
app.set('trust proxy', 1);

const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
const PORT = Number(process.env.PORT);

if (FRONTEND_ORIGINS.length === 0) {
    throw new Error('Missing FRONTEND_ORIGIN in backend/.env');
}
if (!PORT) {
    throw new Error('Missing PORT in backend/.env');
}
if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
    throw new Error('Missing JWT_SECRET in backend/.env');
}
if (!process.env.JWT_REFRESH_SECRET || !process.env.JWT_REFRESH_SECRET.trim()) {
    throw new Error('Missing JWT_REFRESH_SECRET in backend/.env');
}

app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        xFrameOptions: false,
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'blob:', '*'],
                frameAncestors: ["'self'", ...FRONTEND_ORIGINS],
            },
        },
    })
);

app.use(cors({
    origin: (origin, callback) => {
        // Allow non-browser tools (no Origin header) and configured frontend origins.
        if (!origin || FRONTEND_ORIGINS.includes(origin)) {
            return callback(null, true);
        }
        console.warn(`CORS blocked for origin: ${origin}. Allowed: ${FRONTEND_ORIGINS.join(', ')}`);
        // Use false (not Error) so preflight OPTIONS does not return 500.
        return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
});

const heavyScanLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    skip: (req) => req.method === 'GET' || req.method === 'HEAD',
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many scan or optimization requests. Please try again later.' },
});

const zipDownloadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many ZIP download requests. Please try again later.' },
});

const dbPool = require('./db');

dbPool
    .query('SELECT 1')
    .then(() => console.log('Successfully connected to MySQL Database!'))
    .catch((err) => {
        console.error('Error connecting to MySQL:', err.message);
    });

app.use((req, res, next) => {
    req.db = dbPool;
    next();
});

const authRoutes = require('./routes/auth')(dbPool);
app.use('/auth/login', authLimiter);
app.use('/auth/register', authLimiter);
app.use('/auth/refresh', authLimiter);
app.use('/auth', authRoutes);
app.use('/analysis', heavyScanLimiter, analysisRoutes);
app.use('/recommendations', heavyScanLimiter, recommendationsRouter);

// CarbonLens 2.0 API Routes (v1 routes above remain 100% intact)
app.use('/api/v2/agent/analyze', heavyScanLimiter);
app.use('/api/v2/agent', v2AgentRoutes);
app.use('/api/v2/simulations', v2SimulationsRoutes);
app.use('/api/v2/optimization/upload', heavyScanLimiter);
app.use('/api/v2/optimization/upload-zip', heavyScanLimiter);
app.use('/api/v2/optimization/run', heavyScanLimiter);
app.use('/api/v2/optimization/measure-browser', heavyScanLimiter);
app.use('/api/v2/optimization/runs/:id/download', zipDownloadLimiter);
app.use('/api/v2/optimization', v2OptimizationRoutes);
app.use('/api/v2/validation/run', heavyScanLimiter);
app.use('/api/v2/validation', v2ValidationRoutes);
app.use('/api/v2/ml/train', heavyScanLimiter);
app.use('/api/v2/ml/predict', heavyScanLimiter);
app.use('/api/v2/ml', v2MlRoutes);

// Controlled Test Website static hosting for Module 3 & Module 4 (no-cache so Playwright measures actual transfer)
const controlledStaticOpts = {
    etag: false,
    lastModified: false,
    setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-store');
    },
};
const RUNS_SANDBOX_CSP = "sandbox allow-scripts; default-src 'self' 'unsafe-inline' data: blob:";
const controlledRunsStaticOpts = {
    etag: false,
    lastModified: false,
    index: ['index.html', 'index.htm'],
    setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Security-Policy', RUNS_SANDBOX_CSP);
    },
};

function authorizeControlledRunAccess(req, res, next) {
    const { userId, runId } = req.params;
    if (!/^[a-zA-Z0-9_-]+$/.test(userId || '') || !/^[a-zA-Z0-9_-]+$/.test(runId || '')) {
        return res.status(400).json({ error: 'Invalid optimization run path parameters.' });
    }

    const authHeader = req.headers['authorization'];
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    const cookieToken = req.cookies?.accessToken;
    const queryPreviewToken =
        typeof req.query?.previewToken === 'string' && req.query.previewToken.trim()
            ? req.query.previewToken.trim()
            : null;
    const headerOrCookieToken = bearerToken || cookieToken;

    if (!headerOrCookieToken && !queryPreviewToken) {
        return res.status(401).json({ error: 'Authentication required to access controlled run previews.' });
    }

    let decoded;
    let verifiedByPreviewSecret = false;
    if (queryPreviewToken) {
        try {
            decoded = verifyControlledPreviewToken(queryPreviewToken);
            verifiedByPreviewSecret = true;
        } catch {
            return res.status(403).json({ error: 'Invalid or expired preview token.' });
        }
    } else {
        try {
            decoded = verifyControlledPreviewToken(headerOrCookieToken);
            verifiedByPreviewSecret = true;
        } catch {
            try {
                decoded = jwt.verify(headerOrCookieToken, process.env.JWT_SECRET);
            } catch {
                return res.status(403).json({ error: 'Invalid or expired preview token.' });
            }
        }
    }

    if (verifiedByPreviewSecret || decoded?.purpose === 'controlled_run_preview') {
        if (String(decoded.userId) !== String(userId) || String(decoded.runId) !== String(runId)) {
            return res.status(403).json({ error: 'Forbidden: preview token scope mismatch.' });
        }
    } else if (decoded?.id == null || String(decoded.id) !== String(userId)) {
        return res.status(403).json({ error: 'Forbidden: you do not own this optimization run.' });
    }

    req.previewToken = queryPreviewToken && verifiedByPreviewSecret ? queryPreviewToken : null;
    res.setHeader('Content-Security-Policy', RUNS_SANDBOX_CSP);
    res.setHeader('Cache-Control', 'no-store');
    return next();
}

function appendPreviewTokenToUrl(rawUrl, encodedToken) {
    const trimmed = String(rawUrl || '').trim();
    if (
        !trimmed ||
        /^(?:https?:|\/\/|data:|blob:|mailto:|tel:|javascript:|#)/i.test(trimmed) ||
        /[?&]previewToken=/i.test(trimmed)
    ) {
        return rawUrl;
    }
    const hashIndex = trimmed.indexOf('#');
    const baseAndQuery = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed;
    const hashPart = hashIndex >= 0 ? trimmed.slice(hashIndex) : '';
    if (!baseAndQuery) return rawUrl;
    const sep = baseAndQuery.includes('?') ? '&' : '?';
    return `${baseAndQuery}${sep}previewToken=${encodedToken}${hashPart}`;
}

function rewriteRelativePreviewUrls(content, isHtml, encodedToken) {
    const withCssUrls = content.replace(
        /\burl\(\s*(["']?)([^"')]+)\1\s*\)/gi,
        (match, quote, urlVal) => `url(${quote}${appendPreviewTokenToUrl(urlVal, encodedToken)}${quote})`
    );
    if (!isHtml) return withCssUrls;
    return withCssUrls
        .replace(
            /\b(src|href|poster)\s*=\s*(["'])([^"']+)\2/gi,
            (match, attr, quote, urlVal) => `${attr}=${quote}${appendPreviewTokenToUrl(urlVal, encodedToken)}${quote}`
        )
        .replace(/\bsrcset\s*=\s*(["'])([^"']+)\1/gi, (match, quote, srcsetVal) => {
            const updated = srcsetVal
                .split(',')
                .map((entry) => {
                    const parts = entry.trim().split(/\s+/);
                    if (!parts[0]) return entry;
                    parts[0] = appendPreviewTokenToUrl(parts[0], encodedToken);
                    return parts.join(' ');
                })
                .join(', ');
            return `srcset=${quote}${updated}${quote}`;
        });
}

app.use('/controlled-site/original', express.static(ORIGINAL_DIR, controlledStaticOpts));
app.use('/controlled-site/optimized', express.static(OPTIMIZED_DIR, controlledStaticOpts));
app.use('/controlled-site/runs/:userId/:runId', authorizeControlledRunAccess, (req, res, next) => {
    const isolatedRunDir = path.resolve(STORAGE_OPTIMIZATIONS_ROOT, req.params.userId, req.params.runId);
    const rootResolved = path.resolve(STORAGE_OPTIMIZATIONS_ROOT);
    if (!isolatedRunDir.startsWith(rootResolved + path.sep)) {
        return res.status(403).json({ error: 'Forbidden run directory path.' });
    }

    if (req.method === 'GET' && req.previewToken) {
        let decodedRelPath = '/';
        try {
            decodedRelPath = decodeURIComponent(req.path || '/');
        } catch {
            return res.status(400).json({ error: 'Malformed preview path.' });
        }
        const cleanRel = decodedRelPath.replace(/^\/+/, '');
        let candidatePath = cleanRel ? path.resolve(isolatedRunDir, cleanRel) : isolatedRunDir;
        if (
            candidatePath === isolatedRunDir ||
            candidatePath.startsWith(isolatedRunDir + path.sep)
        ) {
            if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isDirectory()) {
                if (!req.path.endsWith('/')) {
                    const queryIdx = req.originalUrl.indexOf('?');
                    const querySuffix = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
                    const baseOnly = queryIdx >= 0 ? req.originalUrl.slice(0, queryIdx) : req.originalUrl;
                    return res.redirect(302, `${baseOnly}/${querySuffix}`);
                }
                candidatePath =
                    ['index.html', 'index.htm']
                        .map((name) => path.join(candidatePath, name))
                        .find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) ||
                    path.join(candidatePath, 'index.html');
            }
            const isHtml = /\.html?$/i.test(candidatePath);
            const isCss = /\.css$/i.test(candidatePath);
            if (
                candidatePath.startsWith(isolatedRunDir + path.sep) &&
                (isHtml || isCss) &&
                fs.existsSync(candidatePath) &&
                fs.statSync(candidatePath).isFile()
            ) {
                const rawText = fs.readFileSync(candidatePath, 'utf8');
                const rewritten = rewriteRelativePreviewUrls(
                    rawText,
                    isHtml,
                    encodeURIComponent(req.previewToken)
                );
                res.setHeader(
                    'Content-Type',
                    isHtml ? 'text/html; charset=utf-8' : 'text/css; charset=utf-8'
                );
                res.setHeader('Content-Security-Policy', RUNS_SANDBOX_CSP);
                res.setHeader('Cache-Control', 'no-store');
                return res.send(rewritten);
            }
        }
    }

    return express.static(isolatedRunDir, controlledRunsStaticOpts)(req, res, () => {
        return res.status(404).json({ error: 'Preview file not found.' });
    });
});
app.use('/controlled-site/runs', (req, res) => {
    return res.status(403).json({ error: 'Direct enumeration of optimization runs is forbidden.' });
});

app.get('/', (req, res) => {
    res.send('CarbonLens 2.0 Backend is working!');
});

ensureHistoryColumns()
    .then(() => {
        console.log('Analysis history columns ready.');
        return ensureV2Tables();
    })
    .then(() => console.log('CarbonLens 2.0 database tables ready.'))
    .catch((error) => {
        console.error('Failed to ensure database tables/columns:', error.message);
    });

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});