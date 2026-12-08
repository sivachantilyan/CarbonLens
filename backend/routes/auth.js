const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

function getCookieOptions() {
    const isProduction = process.env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProduction,
        // Netlify frontend + Render backend are different sites; cookies need SameSite=None.
        sameSite: isProduction ? 'none' : 'lax',
    };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateAuthEmail(email) {
    if (typeof email !== 'string') return null;
    const trimmed = email.trim();
    if (!trimmed || trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) return null;
    return trimmed;
}

module.exports = (db) => {
    const router = express.Router();

    router.post('/register', async (req, res) => {
        const { name, email, password } = req.body || {};

        if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
            return res.status(400).json({ error: 'Name must be between 2 and 100 characters.' });
        }
        const validEmail = validateAuthEmail(email);
        if (!validEmail) {
            return res.status(400).json({ error: 'Please provide a valid email address.' });
        }
        if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
            return res.status(400).json({ error: 'Password must be between 8 and 72 characters.' });
        }

        try {
            const hashedPassword = await bcrypt.hash(password, 10);
            await db.query(
                'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
                [name.trim(), validEmail, hashedPassword]
            );
            return res.status(201).json({ message: 'User registered successfully!' });
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'An account with this email already exists.' });
            }
            console.error('Registration failed:', err.message);
            return res.status(500).json({ error: 'Registration failed.' });
        }
    });

    router.post('/login', async (req, res) => {
        const { email, password } = req.body || {};

        const validEmail = validateAuthEmail(email);
        if (!validEmail) {
            return res.status(400).json({ error: 'Please provide a valid email address.' });
        }
        if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
            return res.status(400).json({ error: 'Password is required.' });
        }

        try {
            const [results] = await db.query(
                'SELECT * FROM users WHERE email = ?',
                [validEmail]
            );

            if (results.length === 0) {
                return res.status(401).json({ error: 'Invalid email or password.' });
            }

            const user = results[0];
            const isMatch = await bcrypt.compare(password, user.password_hash);

            if (!isMatch) {
                return res.status(401).json({ error: 'Invalid email or password.' });
            }

            const accessToken = jwt.sign(
                { id: user.id },
                process.env.JWT_SECRET,
                { expiresIn: '1h' }
            );

            const refreshToken = jwt.sign(
                { id: user.id, jti: crypto.randomUUID() },
                process.env.JWT_REFRESH_SECRET,
                { expiresIn: '7d' }
            );

            const hashedRefreshToken = crypto
                .createHash('sha256')
                .update(refreshToken)
                .digest('hex');

            await db.query(
                'UPDATE users SET refresh_token_hash = ? WHERE id = ?',
                [hashedRefreshToken, user.id]
            );

            const cookieOptions = getCookieOptions();

            res.cookie('accessToken', accessToken, {
                ...cookieOptions,
                maxAge: 60 * 60 * 1000,
            });

            res.cookie('refreshToken', refreshToken, {
                ...cookieOptions,
                maxAge: 7 * 24 * 60 * 60 * 1000,
            });

            return res.json({
                accessToken,
                user: { id: user.id, name: user.name, email: user.email },
            });
        } catch (loginError) {
            console.error('Login failed:', loginError.message);
            return res.status(500).json({ error: 'Login failed. Please try again.' });
        }
    });

    router.post('/refresh', async (req, res) => {
        const refreshToken = req.cookies.refreshToken;
        if (!refreshToken) {
            return res.status(401).json({ error: 'No refresh token' });
        }

        try {
            const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
            const [users] = await db.query(
                'SELECT * FROM users WHERE id = ?',
                [decoded.id]
            );

            if (users.length === 0) {
                return res.status(401).json({ error: 'Invalid refresh token' });
            }

            const userRecord = users[0];
            if (!userRecord.refresh_token_hash) {
                return res.status(401).json({ error: 'Refresh token revoked' });
            }

            let isValid = false;
            if (/^\$2[aby]\$/.test(userRecord.refresh_token_hash)) {
                isValid = await bcrypt.compare(refreshToken, userRecord.refresh_token_hash);
            } else {
                const presentedHash = crypto
                    .createHash('sha256')
                    .update(refreshToken)
                    .digest('hex');
                const a = Buffer.from(presentedHash, 'utf8');
                const b = Buffer.from(String(userRecord.refresh_token_hash), 'utf8');
                isValid = a.length === b.length && crypto.timingSafeEqual(a, b);
            }

            if (!isValid) {
                return res.status(401).json({ error: 'Invalid or replayed refresh token' });
            }

            const accessToken = jwt.sign(
                { id: userRecord.id },
                process.env.JWT_SECRET,
                { expiresIn: '1h' }
            );

            const rotatedRefreshToken = jwt.sign(
                { id: userRecord.id, jti: crypto.randomUUID() },
                process.env.JWT_REFRESH_SECRET,
                { expiresIn: '7d' }
            );
            const rotatedHash = crypto
                .createHash('sha256')
                .update(rotatedRefreshToken)
                .digest('hex');

            await db.query(
                'UPDATE users SET refresh_token_hash = ? WHERE id = ?',
                [rotatedHash, userRecord.id]
            );

            const cookieOptions = getCookieOptions();

            res.cookie('accessToken', accessToken, {
                ...cookieOptions,
                maxAge: 60 * 60 * 1000,
            });

            res.cookie('refreshToken', rotatedRefreshToken, {
                ...cookieOptions,
                maxAge: 7 * 24 * 60 * 60 * 1000,
            });

            res.json({ accessToken });
        } catch (err) {
            return res.status(401).json({ error: 'Token expired or invalid' });
        }
    });

    router.post('/logout', async (req, res) => {
        try {
            let userId = null;
            const refreshToken = req.cookies?.refreshToken;
            if (refreshToken) {
                try {
                    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
                    userId = decoded?.id || null;
                } catch (_) {}
            }
            if (!userId) {
                const authHeader = req.headers['authorization'];
                const bearerToken = authHeader?.startsWith('Bearer ')
                    ? authHeader.split(' ')[1]
                    : null;
                const token = bearerToken || req.cookies?.accessToken;
                if (token) {
                    try {
                        const decoded = jwt.verify(token, process.env.JWT_SECRET);
                        userId = decoded?.id || null;
                    } catch (_) {}
                }
            }

            if (userId) {
                await db.query(
                    'UPDATE users SET refresh_token_hash = NULL WHERE id = ?',
                    [userId]
                );
            }
        } catch (err) {
            console.warn('Logout token revocation warning:', err.message);
        }

        const cookieOptions = getCookieOptions();
        res.clearCookie('accessToken', cookieOptions);
        res.clearCookie('refreshToken', cookieOptions);
        return res.json({ message: 'Logged out successfully.' });
    });

    return router;
};
