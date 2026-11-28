const mongoose = require('mongoose');
const Visit = require('../models/Visit');
const Beneficiary = require('../models/Beneficiary');
const { createVisitSchema } = require('../utils/schemas');
const { evaluateClinicalRisk, detectImplausibleValues } = require('../services/riskEngine');
const { getISTEndOfDayDate, toISTDateObject } = require('../services/dateResolver');

async function validateAndPrepareVisit(rawInput, workerId) {
  const input = createVisitSchema.parse(rawInput);

  const beneficiary = await Beneficiary.findOne({
    _id: input.beneficiary,
    ashaWorker: workerId
  });
  if (!beneficiary) {
    const err = new Error('Beneficiary not found for this ASHA worker');
    err.statusCode = 404;
    err.code = 'BENEFICIARY_NOT_FOUND';
    throw err;
  }

  const visitDate = input.date ? toISTDateObject(input.date) : new Date();
  if (!visitDate) {
    const err = new Error('Invalid visit date');
    err.statusCode = 400;
    err.code = 'INVALID_VISIT_DATE';
    throw err;
  }

  // Reject future-dated visits (beyond end of today in Asia/Kolkata)
  const endOfTodayIST = getISTEndOfDayDate(new Date());
  if (visitDate > endOfTodayIST) {
    const err = new Error('Visit date cannot be in the future');
    err.statusCode = 400;
    err.code = 'FUTURE_VISIT_DATE';
    throw err;
  }

  // Reject visit before LMP (for pregnant/postnatal)
  if (beneficiary.lmp && visitDate < beneficiary.lmp) {
    const err = new Error('Visit date cannot be earlier than beneficiary LMP date');
    err.statusCode = 400;
    err.code = 'VISIT_BEFORE_LMP';
    throw err;
  }

  // Reject newborn visit before DOB
  if (beneficiary.type === 'newborn' && beneficiary.dob && visitDate < beneficiary.dob) {
    const err = new Error('Newborn visit date cannot be earlier than date of birth');
    err.statusCode = 400;
    err.code = 'VISIT_BEFORE_DOB';
    throw err;
  }

  // Reject physiologically implausible values
  const implausible = detectImplausibleValues({
    ...input,
    visitType: input.type,
    patientTypeHint: beneficiary.type
  });
  if (implausible.length > 0) {
    const err = new Error(implausible.map((w) => w.message).join(' '));
    err.statusCode = 400;
    err.code = 'IMPLAUSIBLE_VALUES';
    throw err;
  }

  const nextVisitDate = input.nextVisitDate ? toISTDateObject(input.nextVisitDate) : null;
  const risk = evaluateClinicalRisk({ ...input, visitType: input.type });

  return {
    beneficiary: beneficiary._id,
    ashaWorker: workerId,
    type: input.type,
    visitNumber: input.visitNumber ?? null,
    date: visitDate,
    bp: input.bp || { systolic: null, diastolic: null, status: null },
    weightKg: input.weightKg ?? null,
    hemoglobin: input.hemoglobin ?? null,
    temperatureC: input.temperatureC ?? null,
    babyWeightKg: input.babyWeightKg ?? null,
    medicines: input.medicines || [],
    dangerSigns: input.dangerSigns || [],
    dangerSignsChecked: Boolean(input.dangerSignsChecked),
    breastfeedingStatus: input.breastfeedingStatus ?? null,
    cordCare: input.cordCare ?? null,
    notes: input.notes || '',
    nextVisitDate,
    rawTranscript: input.rawTranscript || '',
    language: input.language || 'hi',
    confidence: input.confidence || {},
    status: input.status || 'confirmed',
    riskFlag: risk.riskFlag,
    riskReasons: risk.riskReasons,
    clientId: input.clientId
  };
}

async function createVisit(req, res, next) {
  try {
    const clientId = req.body && req.body.clientId ? String(req.body.clientId).trim() : null;
    if (clientId) {
      const existing = await Visit.findOne({ ashaWorker: req.workerId, clientId }).populate('beneficiary');
      if (existing) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          visit: existing
        });
      }
    }

    const prepared = await validateAndPrepareVisit(req.body, req.workerId);
    const created = await Visit.create(prepared);
    const populated = await Visit.findById(created._id).populate('beneficiary');

    return res.status(201).json({
      success: true,
      deduplicated: false,
      visit: populated
    });
  } catch (err) {
    // Handle race-condition duplicate key on (ashaWorker, clientId) gracefully
    if (err && err.code === 11000 && req.body && req.body.clientId) {
      const existing = await Visit.findOne({
        ashaWorker: req.workerId,
        clientId: req.body.clientId
      }).populate('beneficiary');
      if (existing) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          visit: existing
        });
      }
    }
    return next(err);
  }
}

async function bulkSyncVisits(req, res, next) {
  try {
    const items = Array.isArray(req.body && req.body.visits) ? req.body.visits : null;
    if (!items || items.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'EMPTY_SYNC_BATCH',
        message: 'visits array is required and must not be empty'
      });
    }
    if (items.length > 50) {
      return res.status(400).json({
        success: false,
        code: 'BATCH_TOO_LARGE',
        message: 'Maximum 50 visits per bulk sync batch'
      });
    }

    const results = [];
    let syncedCount = 0;
    let failedCount = 0;

    for (const item of items) {
      const clientId = item && item.clientId ? String(item.clientId) : null;
      try {
        if (clientId) {
          const existing = await Visit.findOne({ ashaWorker: req.workerId, clientId });
          if (existing) {
            results.push({ clientId, success: true, deduplicated: true, visitId: existing._id.toString() });
            syncedCount += 1;
            continue;
          }
        }

        const prepared = await validateAndPrepareVisit({ ...item, status: 'synced' }, req.workerId);
        const created = await Visit.create(prepared);
        results.push({ clientId: created.clientId, success: true, deduplicated: false, visitId: created._id.toString() });
        syncedCount += 1;
      } catch (err) {
        failedCount += 1;
        results.push({
          clientId,
          success: false,
          code: err.code || 'SYNC_ITEM_FAILED',
          message: err.message || 'Validation failed'
        });
      }
    }

    return res.status(failedCount > 0 && syncedCount > 0 ? 207 : 200).json({
      success: failedCount === 0,
      syncedCount,
      failedCount,
      results
    });
  } catch (err) {
    return next(err);
  }
}

async function listVisits(req, res, next) {
  try {
    const { status, riskFlag, type, from, to, limit = 50 } = req.query;
    const filter = { ashaWorker: req.workerId };
    if (status && ['draft', 'confirmed', 'synced'].includes(status)) filter.status = status;
    if (riskFlag && ['none', 'watch', 'high'].includes(riskFlag)) filter.riskFlag = riskFlag;
    if (type && ['ANC', 'PNC', 'HBNC', 'HBYC'].includes(type)) filter.type = type;

    if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = new Date(from);
      if (to) filter.date.$lte = new Date(to);
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const visits = await Visit.find(filter)
      .populate('beneficiary')
      .sort({ date: -1, createdAt: -1 })
      .limit(safeLimit)
      .lean();

    return res.json({ success: true, visits });
  } catch (err) {
    return next(err);
  }
}

async function getVisitById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_ID',
        message: 'Invalid visit ID'
      });
    }

    const visit = await Visit.findOne({ _id: id, ashaWorker: req.workerId }).populate('beneficiary').lean();
    if (!visit) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Visit not found'
      });
    }

    return res.json({ success: true, visit });
  } catch (err) {
    return next(err);
  }
}

async function updateVisit(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_ID',
        message: 'Invalid visit ID'
      });
    }

    const existing = await Visit.findOne({ _id: id, ashaWorker: req.workerId });
    if (!existing) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Visit not found'
      });
    }

    const merged = {
      beneficiary: existing.beneficiary.toString(),
      type: req.body.type || existing.type,
      visitNumber: req.body.visitNumber !== undefined ? req.body.visitNumber : existing.visitNumber,
      date: req.body.date || existing.date.toISOString(),
      bp: req.body.bp || existing.bp.toObject(),
      weightKg: req.body.weightKg !== undefined ? req.body.weightKg : existing.weightKg,
      hemoglobin: req.body.hemoglobin !== undefined ? req.body.hemoglobin : existing.hemoglobin,
      temperatureC: req.body.temperatureC !== undefined ? req.body.temperatureC : existing.temperatureC,
      babyWeightKg: req.body.babyWeightKg !== undefined ? req.body.babyWeightKg : existing.babyWeightKg,
      medicines: req.body.medicines || existing.medicines.map((m) => m.toObject()),
      dangerSigns: req.body.dangerSigns || existing.dangerSigns,
      dangerSignsChecked:
        req.body.dangerSignsChecked !== undefined ? req.body.dangerSignsChecked : existing.dangerSignsChecked,
      breastfeedingStatus:
        req.body.breastfeedingStatus !== undefined ? req.body.breastfeedingStatus : existing.breastfeedingStatus,
      cordCare: req.body.cordCare !== undefined ? req.body.cordCare : existing.cordCare,
      notes: req.body.notes !== undefined ? req.body.notes : existing.notes,
      nextVisitDate:
        req.body.nextVisitDate !== undefined
          ? req.body.nextVisitDate
          : existing.nextVisitDate
          ? existing.nextVisitDate.toISOString().slice(0, 10)
          : null,
      rawTranscript: existing.rawTranscript,
      language: existing.language,
      confidence: existing.confidence,
      status: req.body.status || existing.status,
      clientId: existing.clientId
    };

    const prepared = await validateAndPrepareVisit(merged, req.workerId);
    Object.assign(existing, prepared);
    await existing.save();
    const populated = await Visit.findById(existing._id).populate('beneficiary');

    return res.json({ success: true, visit: populated });
  } catch (err) {
    return next(err);
  }
}

async function deleteVisit(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_ID',
        message: 'Invalid visit ID'
      });
    }

    const deleted = await Visit.findOneAndDelete({ _id: id, ashaWorker: req.workerId });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Visit not found'
      });
    }

    return res.json({ success: true, deletedId: id });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createVisit,
  bulkSyncVisits,
  listVisits,
  getVisitById,
  updateVisit,
  deleteVisit
};
