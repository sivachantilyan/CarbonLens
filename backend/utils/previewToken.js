const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function getPreviewTokenSecret() {
    if (process.env.JWT_PREVIEW_SECRET && process.env.JWT_PREVIEW_SECRET.trim()) {
        return process.env.JWT_PREVIEW_SECRET.trim();
    }
    const baseSecret = process.env.JWT_SECRET;
    if (!baseSecret || !baseSecret.trim()) {
        return null;
    }
    return crypto
        .createHmac('sha256', baseSecret.trim())
        .update('carbonlens-controlled-run-preview-v1')
        .digest('hex');
}

function signControlledPreviewToken(userId, runId, expiresIn = '2h') {
    const secret = getPreviewTokenSecret();
    if (userId == null || runId == null || !secret) return null;
    return jwt.sign(
        {
            purpose: 'controlled_run_preview',
            userId: String(userId),
            runId: String(runId),
        },
        secret,
        { expiresIn }
    );
}

function verifyControlledPreviewToken(token) {
    const secret = getPreviewTokenSecret();
    if (!token || !secret) {
        throw new Error('Preview token verification unavailable.');
    }
    const decoded = jwt.verify(token, secret);
    if (decoded?.purpose !== 'controlled_run_preview') {
        throw new Error('Invalid preview token purpose.');
    }
    return decoded;
}

module.exports = {
    getPreviewTokenSecret,
    signControlledPreviewToken,
    verifyControlledPreviewToken,
};
