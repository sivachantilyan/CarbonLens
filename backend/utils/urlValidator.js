// backend/utils/urlValidator.js
const dns = require('dns');
const net = require('net');

function isPrivateOrReservedIpv4(ip) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (Loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (Link-local / Cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
    if (a >= 224) return true; // Multicast & reserved
    return false;
}

function isPrivateOrReservedIp(rawIp) {
    const ip = String(rawIp || '').replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
    const version = net.isIP(ip);
    if (version === 4) {
        return isPrivateOrReservedIpv4(ip);
    }
    if (version === 6) {
        if (ip === '::' || ip === '::1') return true;
        if (ip.startsWith('::ffff:')) {
            const mapped = ip.slice(7);
            if (net.isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
            const hexParts = mapped.split(':');
            if (hexParts.length === 2 && hexParts.every((p) => /^[0-9a-f]{1,4}$/i.test(p))) {
                const hi = parseInt(hexParts[0], 16);
                const lo = parseInt(hexParts[1], 16);
                const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
                return isPrivateOrReservedIpv4(ipv4);
            }
        }
        // Unique local (fc00::/7 -> fc.. or fd..)
        if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
        // Link-local (fe80::/10 -> fe80..febf)
        if (/^fe[89ab][0-9a-f]/i.test(ip)) return true;
        // Multicast (ff00::/8)
        if (ip.startsWith('ff')) return true;
        return false;
    }
    return true;
}

function isControlledLocalUrl(parsedUrl) {
    const port = String(process.env.PORT || 5000);
    const configuredBaseStr = (
        process.env.CONTROLLED_SITE_BASE_URL || `http://127.0.0.1:${port}/controlled-site`
    ).replace(/\/+$/, '');
    try {
        const baseParsed = new URL(configuredBaseStr);
        const basePath = baseParsed.pathname.replace(/\/+$/, '');
        if (
            parsedUrl.origin === baseParsed.origin &&
            (parsedUrl.pathname === basePath || parsedUrl.pathname.startsWith(`${basePath}/`))
        ) {
            return true;
        }
    } catch (_) {}
    const host = parsedUrl.hostname.toLowerCase();
    const urlPort = parsedUrl.port || (parsedUrl.protocol === 'https:' ? '443' : '80');
    if (
        (host === '127.0.0.1' || host === 'localhost') &&
        urlPort === port &&
        (parsedUrl.pathname === '/controlled-site' || parsedUrl.pathname.startsWith('/controlled-site/'))
    ) {
        return true;
    }
    return false;
}

function ssrfSafeLookup(hostname, options, callback) {
    const cb = typeof options === 'function' ? options : callback;
    const opts = typeof options === 'object' && options !== null ? options : {};
    const wantsAll = Boolean(opts.all);
    const cleaned = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase();

    if (
        !cleaned ||
        cleaned === 'localhost' ||
        cleaned.endsWith('.localhost') ||
        cleaned.endsWith('.local') ||
        cleaned.endsWith('.internal')
    ) {
        return cb(createValidationError('Scanning localhost or internal hostnames is not permitted.'));
    }

    const ipVersion = net.isIP(cleaned);
    if (ipVersion !== 0) {
        if (isPrivateOrReservedIp(cleaned)) {
            return cb(
                createValidationError('Scanning private, loopback, or link-local IP addresses is not permitted.')
            );
        }
        return wantsAll ? cb(null, [{ address: cleaned, family: ipVersion }]) : cb(null, cleaned, ipVersion);
    }

    dns.promises
        .lookup(cleaned, { all: true })
        .then((records) => {
            if (!Array.isArray(records) || records.length === 0) {
                return cb(createValidationError(`No DNS records found for hostname "${cleaned}".`));
            }
            for (const rec of records) {
                if (isPrivateOrReservedIp(rec.address)) {
                    return cb(
                        createValidationError(
                            'Target hostname resolves to a private, loopback, or link-local IP address.'
                        )
                    );
                }
            }
            const matching =
                opts.family === 4 || opts.family === 6
                    ? records.filter((r) => r.family === opts.family)
                    : records;
            const picked = matching.length > 0 ? matching : records;
            return wantsAll ? cb(null, picked) : cb(null, picked[0].address, picked[0].family);
        })
        .catch((err) => {
            cb(
                createValidationError(
                    `Failed to resolve target hostname "${cleaned}": ${err.code || err.message}`
                )
            );
        });
}

function createValidationError(message) {
    const err = new Error(message);
    err.statusCode = 400;
    err.code = 'INVALID_TARGET_URL';
    return err;
}

/**
 * Validates that a target URL is a public http/https URL and does not resolve
 * to localhost, link-local, or private RFC1918/IPv6 ranges (SSRF guard).
 *
 * @param {string} rawUrl
 * @param {{ allowControlledLocal?: boolean }} [options]
 * @returns {Promise<{ valid: true, parsedUrl: URL, normalizedUrl: string }>}
 */
async function validatePublicHttpUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        throw createValidationError('Target URL must be a non-empty string.');
    }

    let parsedUrl;
    try {
        parsedUrl = new URL(rawUrl.trim());
    } catch {
        throw createValidationError('Invalid URL format.');
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw createValidationError(`Unsupported URL protocol "${parsedUrl.protocol}". Only http: and https: are allowed.`);
    }

    if (options.allowControlledLocal && isControlledLocalUrl(parsedUrl)) {
        return {
            valid: true,
            parsedUrl,
            normalizedUrl: parsedUrl.href,
            isControlledLocal: true,
        };
    }

    const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (!hostname) {
        throw createValidationError('URL must include a valid hostname.');
    }

    if (
        hostname === 'localhost' ||
        hostname.endsWith('.localhost') ||
        hostname.endsWith('.local') ||
        hostname.endsWith('.internal')
    ) {
        throw createValidationError('Scanning localhost or internal hostnames is not permitted.');
    }

    if (net.isIP(hostname) !== 0 && isPrivateOrReservedIp(hostname)) {
        throw createValidationError('Scanning private, loopback, or link-local IP addresses is not permitted.');
    }

    let records;
    try {
        records = await dns.promises.lookup(hostname, { all: true });
    } catch (dnsErr) {
        throw createValidationError(`Failed to resolve target hostname "${hostname}": ${dnsErr.code || dnsErr.message}`);
    }

    if (!Array.isArray(records) || records.length === 0) {
        throw createValidationError(`No DNS records found for hostname "${hostname}".`);
    }

    for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
            throw createValidationError('Target hostname resolves to a private, loopback, or link-local IP address.');
        }
    }

    return {
        valid: true,
        parsedUrl,
        normalizedUrl: parsedUrl.href,
        isControlledLocal: false,
    };
}

module.exports = {
    validatePublicHttpUrl,
    isPrivateOrReservedIp,
    isControlledLocalUrl,
    ssrfSafeLookup,
};
