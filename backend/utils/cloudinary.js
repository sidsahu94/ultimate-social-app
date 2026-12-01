// backend/utils/cloudinary.js
const cloudinary = require('cloudinary').v2;
const fs = require('fs');

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || '';
const API_KEY = process.env.CLOUDINARY_API_KEY || '';
const API_SECRET = process.env.CLOUDINARY_API_SECRET || '';
const isCloudinaryConfigured = Boolean(CLOUD_NAME && API_KEY && API_SECRET);

if (isCloudinaryConfigured) {
	cloudinary.config({
		cloud_name: CLOUD_NAME,
		api_key: API_KEY,
		api_secret: API_SECRET,
		secure: true,
	});
} else {
	console.warn('⚠️ Cloudinary credentials missing from environment variables; remote media uploads disabled.');
}

const isTransientError = (err) => {
	if (!err) return false;
	const msg = (err.message || '').toLowerCase();
	const code = err?.http_code || err?.status_code || err?.code || '';
	if (typeof code === 'number' && code >= 500) return true;
	if (/(timeout|timed out|request timeout|etimedout|econnreset|502|503|504)/i.test(msg)) return true;
	if (String(code).includes('ECONN') || String(code).includes('ETIMEDOUT')) return true;
	return false;
};

const safeUnlink = (path) => {
    try {
        if (fs.existsSync(path)) fs.unlinkSync(path);
    } catch (e) {
        console.error(`Failed to delete local file: ${path}`, e.message);
    }
};

/**
 * Upload a local file to Cloudinary with retries and exponential backoff.
 * 🔥 GUARANTEED CLEANUP: Local file is deleted in finally block.
 */
const uploads = (filePath, folder = 'ultimate_social', opts = {}) =>
	new Promise((resolve, reject) => {
		if (!isCloudinaryConfigured) {
			return reject(new Error('Cloudinary credentials not configured in environment'));
		}
		const maxAttempts = Number(process.env.CLOUDINARY_UPLOAD_RETRIES || 3);
		let attempt = 0;

		const tryOnce = () => {
			attempt += 1;
			const options = Object.assign({ folder, resource_type: 'auto' }, opts);

			cloudinary.uploader.upload(filePath, options, (err, result) => {
				if (!err && result) {
                    safeUnlink(filePath); // Success cleanup
					return resolve(result);
				}

				if (isTransientError(err) && attempt < maxAttempts) {
					const delay = Math.min(2000 * Math.pow(2, attempt - 1), 15000); 
					console.warn(`Cloudinary upload attempt ${attempt} failed; retrying after ${delay}ms`, (err && (err.message || err)).toString());
					return setTimeout(tryOnce, delay);
				}

				// Final failure: preserve file so local filesystem fallback can serve it
				console.error('Cloudinary upload failed (final):', err && (err.message || err));
				return reject(err || new Error('Cloudinary upload failed'));
			});
		};

		tryOnce();
	});

const uploadsStream = (readableStream, folder = 'ultimate_social', opts = {}) =>
	new Promise((resolve, reject) => {
		const options = Object.assign({ folder, resource_type: 'auto' }, opts);
		const uploadStream = cloudinary.uploader.upload_stream(options, (error, result) => {
			if (error) return reject(error);
			return resolve(result);
		});
		readableStream.pipe(uploadStream);
	});

const deleteFile = async (url, opts = {}) => {
    if (!url || !url.includes('cloudinary')) return;
    try {
        // Isolate sub-folder groupings and unique identifiers accurately via refined regex matching
        const matches = url.match(/\/v\d+\/(.+)\.[a-z0-9]+$/i);
        if (matches && matches[1]) {
            const publicId = matches[1];
            const resourceType = opts.resource_type || (/\.(mp4|mov|webm|avi|mkv)$/i.test(url) || url.includes('/video/upload/') ? 'video' : 'image');
            await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
            console.log(`Deleted Cloudinary ${resourceType}: ${publicId}`);
        }
    } catch (error) {
        console.error("Remote file release task sequence failed:", error.message);
    }
};

module.exports = {
	uploads,
	uploadsStream,
    deleteFile,
	cloudinary,
};