const mongoose = require('mongoose');
const Beneficiary = require('../models/Beneficiary');
const { beneficiaryInputSchema } = require('../utils/schemas');
const { computeNameSimilarity } = require('../services/nameMatcher');
const { toISTDateObject } = require('../services/dateResolver');

async function listBeneficiaries(req, res, next) {
  try {
    const typeFilter = req.query.type;
    const query = { ashaWorker: req.workerId };
    if (typeFilter && ['pregnant', 'newborn', 'postnatal'].includes(typeFilter)) {
      query.type = typeFilter;
    }

    const beneficiaries = await Beneficiary.find(query).sort({ updatedAt: -1 }).lean();
    return res.json({ success: true, beneficiaries });
  } catch (err) {
    return next(err);
  }
}

async function searchBeneficiaries(req, res, next) {
  try {
    const q = (req.query.q || '').trim();
    const all = await Beneficiary.find({ ashaWorker: req.workerId }).lean();
    if (!q) {
      return res.json({ success: true, beneficiaries: all.slice(0, 20) });
    }

    const scored = all
      .map((b) => {
        const nameScore = computeNameSimilarity(q, b.name);
        const villageScore = b.village ? computeNameSimilarity(q, b.village) * 0.85 : 0;
        const husbandScore = b.husbandOrFatherName ? computeNameSimilarity(q, b.husbandOrFatherName) * 0.85 : 0;
        const score = Math.max(nameScore, villageScore, husbandScore);
        return { ...b, score: Number(score.toFixed(3)) };
      })
      .filter((item) => item.score >= 0.55)
      .sort((a, b) => b.score - a.score);

    return res.json({ success: true, beneficiaries: scored.slice(0, 20) });
  } catch (err) {
    return next(err);
  }
}

async function createBeneficiary(req, res, next) {
  try {
    const parsed = beneficiaryInputSchema.parse(req.body);
    const lmpDate = parsed.lmp ? toISTDateObject(parsed.lmp) : undefined;
    const eddDate = parsed.edd ? toISTDateObject(parsed.edd) : undefined;
    const dobDate = parsed.dob ? toISTDateObject(parsed.dob) : undefined;

    if (lmpDate && eddDate && eddDate < lmpDate) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATES',
        message: 'EDD cannot be earlier than LMP'
      });
    }

    const doc = await Beneficiary.create({
      ...parsed,
      phone: parsed.phone || undefined,
      lmp: lmpDate,
      edd: eddDate,
      dob: dobDate,
      motherRef: parsed.motherRef || undefined,
      ashaWorker: req.workerId
    });

    return res.status(201).json({ success: true, beneficiary: doc });
  } catch (err) {
    return next(err);
  }
}

async function updateBeneficiary(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_ID',
        message: 'Invalid beneficiary ID'
      });
    }

    const parsed = beneficiaryInputSchema.partial().parse(req.body);
    const updates = { ...parsed };
    if (updates.lmp !== undefined) updates.lmp = updates.lmp ? toISTDateObject(updates.lmp) : null;
    if (updates.edd !== undefined) updates.edd = updates.edd ? toISTDateObject(updates.edd) : null;
    if (updates.dob !== undefined) updates.dob = updates.dob ? toISTDateObject(updates.dob) : null;
    if (updates.phone === '') updates.phone = undefined;

    const updated = await Beneficiary.findOneAndUpdate(
      { _id: id, ashaWorker: req.workerId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Beneficiary not found'
      });
    }

    return res.json({ success: true, beneficiary: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listBeneficiaries,
  searchBeneficiaries,
  createBeneficiary,
  updateBeneficiary
};
