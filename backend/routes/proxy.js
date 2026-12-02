// backend/routes/proxy.js
const express = require('express');
const router = express.Router();
const axios = require('axios');
const dns = require('dns').promises;
const net = require('net');

// Strict image CDN whitelist
const ALLOWED_HOSTS = [
    'res.cloudinary.com',
    'images.unsplash.com',
    'plus.unsplash.com',
    'loremflickr.com',
    'avatars.githubusercontent.com',
    'lh3.googleusercontent.com',
];

const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif'
];

const MAX_BYTES = 5 * 1024 * 1024;

const isPrivateIp = (ip) => {
    if (!ip) return true;
    const clean = ip.replace(/^::ffff:/i, '');
    const version = net.isIP(clean);
    if (version === 4) {
        const parts = clean.split('.').map(Number);
        if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
        const [a, b] = parts;
        if (a === 10 || a === 127 || a === 0) return true;
        if (a === 169 && b === 254) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a === 100 && b >= 64 && b <= 127) return true;
        return false;
    }
    if (version === 6) {
        const lower = clean.toLowerCase();
        if (lower === '::1' || lower === '::') return true;
        if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
            return true;
        }
        return false;
    }
    return true;
};

router.get('/image', async (req, res) => {
    const url = req.query.url;
    if (!url || typeof url !== 'string' || url.length > 2048) {
        return res.status(400).json({ message: 'Valid url param required' });
    }

    try {
        // 1. Strict HTTPS URL Validation (no embedded credentials, no non-443 ports)
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || (parsed.port && parsed.port !== '443')) {
            return res.status(403).json({ message: 'Only standard HTTPS URLs are permitted' });
        }

        // 2. Strict Hostname Allowlist Check
        if (!ALLOWED_HOSTS.includes(parsed.hostname.toLowerCase())) {
            console.error(`Proxy rejected: Host not allowed: ${parsed.hostname}`);
            return res.status(403).json({ message: 'Host not allowed' });
        }

        // 3. SSRF DNS Resolution Guard (reject private/loopback/link-local IPs)
        const records = await dns.lookup(parsed.hostname, { all: true });
        if (!Array.isArray(records) || records.length === 0 || records.some((rec) => isPrivateIp(rec.address))) {
            return res.status(403).json({ message: 'Resolved target address is forbidden' });
        }

        // 4. Fetch with redirects disabled & strict 5MB limit
        const r = await axios.get(parsed.toString(), {
            responseType: 'stream',
            timeout: 10000,
            maxRedirects: 0,
            maxContentLength: MAX_BYTES,
            maxBodyLength: MAX_BYTES,
            headers: {
                Authorization: undefined
            }
        });

        // 5. Strict Content-Type verification (excludes SVG to prevent active script execution)
        const rawContentType = (r.headers['content-type'] || '').toLowerCase().split(';')[0].trim();
        if (!ALLOWED_MIME_TYPES.includes(rawContentType)) {
            if (r.data && typeof r.data.destroy === 'function') r.data.destroy();
            return res.status(415).json({ message: 'Invalid content type. Only verified image streams permitted.' });
        }

        res.setHeader('Content-Type', rawContentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

        if (r.headers['cache-control']) res.setHeader('Cache-Control', r.headers['cache-control']);
        if (r.headers['content-length']) res.setHeader('Content-Length', r.headers['content-length']);

        let transferred = 0;
        r.data.on('data', (chunk) => {
            transferred += chunk.length;
            if (transferred > MAX_BYTES) {
                r.data.destroy(new Error('Image exceeds maximum permitted 5MB size'));
            }
        });

        r.data.on('error', (err) => {
            console.error('Proxy stream pipe error:', err.message);
            if (!res.headersSent) {
                res.status(502).json({ message: 'Image stream failed' });
            } else {
                res.end();
            }
        });

        r.data.pipe(res);
    } catch (err) {
        const errorMsg = err?.message || 'Proxy fetch failed';
        if (!res.headersSent) {
            const statusCode = err.response?.status && err.response.status >= 400 ? err.response.status : 502;
            return res.status(statusCode).json({ message: `Proxy fetch failed: ${errorMsg}` });
        }
        res.end();
    }
});

module.exports = router;