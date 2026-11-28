const multer = require('multer');

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp3',
  'audio/mpeg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
  'video/webm' // Some mobile Chromium MediaRecorder builds emit video/webm for audio+opus
]);

const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 1
  },
  fileFilter: (_req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      const err = new Error(`Unsupported audio format: ${file.mimetype || 'unknown'}`);
      err.statusCode = 400;
      err.code = 'UNSUPPORTED_AUDIO_FORMAT';
      return cb(err);
    }
    return cb(null, true);
  }
});

module.exports = { uploadAudio, ALLOWED_AUDIO_MIMES };
