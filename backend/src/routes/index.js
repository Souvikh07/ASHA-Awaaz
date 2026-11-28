const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { voiceLimiter } = require('../middleware/rateLimiter');
const { uploadAudio } = require('../middleware/upload');
const authController = require('../controllers/authController');
const voiceController = require('../controllers/voiceController');
const beneficiaryController = require('../controllers/beneficiaryController');
const visitController = require('../controllers/visitController');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();

// Health check
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    service: 'asha-awaaz-api',
    timestamp: new Date().toISOString()
  });
});

// Auth routes (public register/login, protected me)
router.post('/auth/register', authController.register);
router.post('/auth/login', authController.login);
router.get('/auth/me', requireAuth, authController.getMe);

// All remaining routes require JWT
router.use(requireAuth);

// Voice routes (stricter rate limiter)
router.post('/voice/process', voiceLimiter, uploadAudio.single('audio'), voiceController.processAudio);
router.post('/voice/parse-text', voiceLimiter, voiceController.parseText);
router.post('/voice/correct', voiceLimiter, uploadAudio.single('audio'), voiceController.correctDraft);

// Beneficiaries
router.get('/beneficiaries/search', beneficiaryController.searchBeneficiaries);
router.get('/beneficiaries', beneficiaryController.listBeneficiaries);
router.post('/beneficiaries', beneficiaryController.createBeneficiary);
router.put('/beneficiaries/:id', beneficiaryController.updateBeneficiary);

// Visits
router.post('/visits/bulk-sync', visitController.bulkSyncVisits);
router.post('/visits', visitController.createVisit);
router.get('/visits', visitController.listVisits);
router.get('/visits/:id', visitController.getVisitById);
router.put('/visits/:id', visitController.updateVisit);
router.delete('/visits/:id', visitController.deleteVisit);

// Dashboard
router.get('/dashboard/stats', dashboardController.getDashboardStats);

module.exports = router;
