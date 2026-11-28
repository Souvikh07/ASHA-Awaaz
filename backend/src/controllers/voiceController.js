const { z } = require('zod');
const Beneficiary = require('../models/Beneficiary');
const Visit = require('../models/Visit');
const { extractVisitData, extractCorrection } = require('../services/gemini');
const { matchBeneficiaries } = require('../services/nameMatcher');
const { detectImplausibleValues, evaluateClinicalRisk } = require('../services/riskEngine');
const { buildReadbackSummary } = require('../services/summaryBuilder');

const parseTextSchema = z.object({
  text: z.string().trim().min(1, 'Text is required').max(4000),
  preferredLanguage: z.enum(['hi', 'bho', 'hinglish', 'en']).optional()
}).strict();

/**
 * Enriches an extracted visit item with beneficiary matching, visit number conflict warnings,
 * implausible value flags, clinical risk evaluation, and spoken summary.
 */
async function enrichExtractedVisit(visitItem, workerBeneficiaries, workerId, preferredLanguage) {
  const matchResult = matchBeneficiaries(visitItem.patientName, workerBeneficiaries, {
    villageHint: visitItem.villageHint,
    husbandOrFatherHint: visitItem.husbandOrFatherHint
  });

  const warnings = detectImplausibleValues(visitItem);

  // Visit number conflict checks when beneficiary is uniquely matched
  if (matchResult.selectedBeneficiaryId && visitItem.visitNumber) {
    const prevVisits = await Visit.find({
      ashaWorker: workerId,
      beneficiary: matchResult.selectedBeneficiaryId,
      type: visitItem.visitType || 'ANC'
    })
      .select('visitNumber date')
      .lean();

    const duplicateNum = prevVisits.find((v) => v.visitNumber === visitItem.visitNumber);
    if (duplicateNum) {
      warnings.push({
        field: 'visitNumber',
        message: `Visit #${visitItem.visitNumber} (${visitItem.visitType || 'ANC'}) already exists for this patient. Please confirm before saving.`
      });
    } else if (visitItem.visitNumber > prevVisits.length + 1) {
      warnings.push({
        field: 'visitNumber',
        message: `Visit #${visitItem.visitNumber} spoken, but only ${prevVisits.length} previous visit(s) recorded. Please verify.`
      });
    }
  }

  if (!visitItem.patientName) {
    warnings.push({
      field: 'patientName',
      message: 'Patient name missing. Kis mahila ka visit tha?'
    });
  } else if (matchResult.status === 'ambiguous') {
    warnings.push({
      field: 'patientName',
      message: `Multiple beneficiaries match "${visitItem.patientName}". Please choose by husband name or village.`
    });
  } else if (matchResult.status === 'not_found') {
    warnings.push({
      field: 'patientName',
      message: `"${visitItem.patientName}" not found in your register. You can add her as a new beneficiary.`
    });
  }

  const risk = evaluateClinicalRisk(visitItem);
  const summaryText = buildReadbackSummary(
    visitItem,
    risk,
    preferredLanguage,
    matchResult.disambiguationRequired
  );

  return {
    extracted: visitItem,
    confidences: visitItem.confidences || {},
    matchedBeneficiaries: matchResult,
    missingFields: visitItem.missingFields || [],
    warnings,
    risk,
    summaryText
  };
}

async function buildVoiceResponse({ extraction, worker, fallbackReason, extractionMode }) {
  const preferredLanguage = worker.preferredLanguage || 'hi';

  if (!extraction.isHealthVisit || extraction.visits.length === 0) {
    return {
      success: true,
      isHealthVisit: false,
      nonVisitReason: extraction.nonVisitReason || 'Yeh visit jaisa nahi laga.',
      transcript: extraction.transcript,
      language: extraction.language,
      extractionMode,
      fallbackReason,
      visits: [],
      extracted: null,
      confidences: {},
      matchedBeneficiaries: { status: 'missing', matches: [], selectedBeneficiaryId: null, disambiguationRequired: false },
      missingFields: [],
      warnings: [{ field: 'transcript', message: extraction.nonVisitReason || 'Yeh visit jaisa nahi laga.' }],
      risk: evaluateClinicalRisk(null),
      summaryText:
        preferredLanguage === 'en'
          ? 'This did not sound like a health visit. Please dictate patient name and checkup details.'
          : 'Yeh visit jaisa nahi laga. Kripya patient ka naam aur checkup bolein.'
    };
  }

  const workerBeneficiaries = await Beneficiary.find({ ashaWorker: worker._id }).lean();

  const enrichedVisits = [];
  for (const item of extraction.visits) {
    const enriched = await enrichExtractedVisit(item, workerBeneficiaries, worker._id, preferredLanguage);
    enrichedVisits.push(enriched);
  }

  const primary = enrichedVisits[0];

  return {
    success: true,
    isHealthVisit: true,
    nonVisitReason: null,
    transcript: extraction.transcript,
    language: extraction.language,
    extractionMode,
    fallbackReason,
    multiplePatients: enrichedVisits.length > 1,
    visits: enrichedVisits,
    // Top-level fields for primary visit (matches API spec directly)
    extracted: primary.extracted,
    confidences: primary.confidences,
    matchedBeneficiaries: primary.matchedBeneficiaries,
    missingFields: primary.missingFields,
    warnings: primary.warnings,
    risk: primary.risk,
    summaryText:
      enrichedVisits.length > 1
        ? `${enrichedVisits.length} patients detected. First: ${primary.summaryText}`
        : primary.summaryText
  };
}

async function processAudio(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        code: 'NO_AUDIO_FILE',
        message: 'Audio file is required'
      });
    }

    // Empty/silent or too-short buffer check (e.g. < 500 bytes is typically silent/corrupt header)
    if (!req.file.buffer || req.file.buffer.length < 500) {
      return res.status(400).json({
        success: false,
        code: 'EMPTY_OR_SHORT_AUDIO',
        message: 'Recording was empty or too short (<1s). Please speak again.'
      });
    }

    const durationSec = Number(req.body && req.body.durationSec ? req.body.durationSec : 0);
    if (durationSec > 60) {
      return res.status(400).json({
        success: false,
        code: 'AUDIO_TOO_LONG',
        message: 'Recording exceeds 60 seconds limit. Please keep visits concise.'
      });
    }

    const fallbackText = req.body && typeof req.body.fallbackText === 'string' ? req.body.fallbackText.trim() : null;
    const baseMime = (req.file.mimetype || 'audio/webm').split(';')[0].trim();

    const { data, extractionMode, fallbackReason } = await extractVisitData({
      audioBuffer: req.file.buffer,
      mimeType: baseMime === 'video/webm' ? 'audio/webm' : baseMime,
      text: fallbackText
    });

    // Explicitly drop buffer reference for privacy
    req.file.buffer = null;

    const payload = await buildVoiceResponse({
      extraction: data,
      worker: req.worker,
      fallbackReason,
      extractionMode
    });

    return res.json(payload);
  } catch (err) {
    if (req.file) req.file.buffer = null;
    return next(err);
  }
}

async function parseText(req, res, next) {
  try {
    const parsed = parseTextSchema.parse(req.body);
    const workerObj = req.worker.toObject();
    if (parsed.preferredLanguage) {
      workerObj.preferredLanguage = parsed.preferredLanguage;
    }

    const { data, extractionMode, fallbackReason } = await extractVisitData({
      text: parsed.text
    });

    const payload = await buildVoiceResponse({
      extraction: data,
      worker: workerObj,
      fallbackReason,
      extractionMode
    });

    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

async function correctDraft(req, res, next) {
  try {
    let currentDraft = req.body.currentDraft;
    if (typeof currentDraft === 'string') {
      try {
        currentDraft = JSON.parse(currentDraft);
      } catch (_e) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_DRAFT_JSON',
          message: 'currentDraft must be valid JSON'
        });
      }
    }

    if (!currentDraft || typeof currentDraft !== 'object') {
      return res.status(400).json({
        success: false,
        code: 'MISSING_DRAFT',
        message: 'currentDraft object is required'
      });
    }

    const correctionText = req.body.correctionText ? String(req.body.correctionText).trim() : null;
    const fieldHint = req.body.fieldHint ? String(req.body.fieldHint).trim() : null;
    const audioBuffer = req.file ? req.file.buffer : null;
    const mimeType = req.file ? req.file.mimetype.split(';')[0].trim() : null;

    const { updatedDraft, correctionTranscript, extractionMode } = await extractCorrection({
      currentDraft,
      correctionText,
      audioBuffer,
      mimeType,
      fieldHint
    });

    if (req.file) req.file.buffer = null;

    const preferredLanguage = req.worker.preferredLanguage || 'hi';
    const skipDbLookup =
      fieldHint &&
      fieldHint !== 'patientName' &&
      fieldHint !== 'visitNumber' &&
      currentDraft.patientName === updatedDraft.patientName;

    let enriched;
    if (skipDbLookup) {
      const warnings = detectImplausibleValues(updatedDraft);
      const risk = evaluateClinicalRisk(updatedDraft);
      const summaryText = buildReadbackSummary(updatedDraft, risk, preferredLanguage, false);
      enriched = {
        extracted: updatedDraft,
        confidences: updatedDraft.confidences || {},
        matchedBeneficiaries: null,
        missingFields: updatedDraft.missingFields || [],
        warnings,
        risk,
        summaryText
      };
    } else {
      const workerBeneficiaries = await Beneficiary.find({ ashaWorker: req.worker._id }).lean();
      enriched = await enrichExtractedVisit(
        updatedDraft,
        workerBeneficiaries,
        req.worker._id,
        preferredLanguage
      );
    }

    return res.json({
      success: true,
      correctionTranscript,
      extractionMode,
      ...enriched
    });
  } catch (err) {
    if (req.file) req.file.buffer = null;
    return next(err);
  }
}

module.exports = {
  processAudio,
  parseText,
  correctDraft
};
