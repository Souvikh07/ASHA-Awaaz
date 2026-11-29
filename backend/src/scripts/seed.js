const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const { env } = require('../config/env');
const { connectDB } = require('../config/db');
const ASHAWorker = require('../models/ASHAWorker');
const Beneficiary = require('../models/Beneficiary');
const Visit = require('../models/Visit');
const { evaluateClinicalRisk } = require('../services/riskEngine');

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
}

async function seedData({ reset = true } = {}) {
  const demoPhone = '9876543210';
  let worker = await ASHAWorker.findOne({ phone: demoPhone });

  if (worker && !reset) {
    return { worker, skipped: true };
  }

  if (worker && reset) {
    await Visit.deleteMany({ ashaWorker: worker._id });
    await Beneficiary.deleteMany({ ashaWorker: worker._id });
    await ASHAWorker.deleteOne({ _id: worker._id });
  }

  const passwordHash = await bcrypt.hash('asha1234', 10);
  worker = await ASHAWorker.create({
    name: 'Kiran Kumari',
    phone: demoPhone,
    village: 'Rampurwa',
    block: 'Bettiah',
    district: 'West Champaran',
    state: 'Bihar',
    passwordHash,
    preferredLanguage: 'hi'
  });

  const beneficiariesInput = [
    { name: 'Sunita Devi', husbandOrFatherName: 'Ramesh Yadav', age: 24, village: 'Rampurwa', phone: '9801122334', type: 'pregnant', lmp: daysAgo(190), edd: daysFromNow(90) },
    { name: 'Sunita Devi', husbandOrFatherName: 'Manoj Mahto', age: 27, village: 'Pipra', phone: '9801122335', type: 'pregnant', lmp: daysAgo(150), edd: daysFromNow(130) },
    { name: 'सविता देवी', husbandOrFatherName: 'विनोद सिंह', age: 25, village: 'Rampurwa', phone: '9801122336', type: 'pregnant', lmp: daysAgo(140), edd: daysFromNow(140) },
    { name: 'Rekha Devi', husbandOrFatherName: 'Suresh Sah', age: 23, village: 'Rampurwa', phone: '9801122337', type: 'pregnant', lmp: daysAgo(210), edd: daysFromNow(70) },
    { name: 'Meena Devi', husbandOrFatherName: 'Rajesh Paswan', age: 26, village: 'Belwa', phone: '9801122338', type: 'postnatal' },
    { name: 'Meena Devi ka Shishu', husbandOrFatherName: 'Rajesh Paswan', age: 0, village: 'Belwa', type: 'newborn', dob: daysAgo(7) },
    { name: 'Poonam Kumari', husbandOrFatherName: 'Dinesh Thakur', age: 22, village: 'Rampurwa', phone: '9801122339', type: 'pregnant', lmp: daysAgo(220), edd: daysFromNow(60) },
    { name: 'Sita Devi', husbandOrFatherName: 'Lallan Prasad', age: 28, village: 'Pipra', phone: '9801122340', type: 'pregnant', lmp: daysAgo(180), edd: daysFromNow(100) },
    { name: 'Geeta Devi', husbandOrFatherName: 'Anil Ram', age: 29, village: 'Rampurwa', phone: '9801122341', type: 'pregnant', lmp: daysAgo(120), edd: daysFromNow(160) },
    { name: 'Kavita Devi', husbandOrFatherName: 'Santosh Mandal', age: 21, village: 'Belwa', phone: '9801122342', type: 'postnatal' },
    { name: 'Kavita ka Baby', husbandOrFatherName: 'Santosh Mandal', age: 0, village: 'Belwa', type: 'newborn', dob: daysAgo(14) },
    { name: 'Anita Devi', husbandOrFatherName: 'Mukesh Jha', age: 26, village: 'Rampurwa', phone: '9801122343', type: 'pregnant', lmp: daysAgo(235), edd: daysFromNow(45) },
    { name: 'Phoolmati Devi', husbandOrFatherName: 'Harishankar Bind', age: 30, village: 'Pipra', phone: '9801122344', type: 'pregnant', lmp: daysAgo(170), edd: daysFromNow(110) },
    { name: 'Rinku Devi', husbandOrFatherName: 'Pappu Kumar', age: 24, village: 'Rampurwa', phone: '9801122345', type: 'newborn', dob: daysAgo(21) },
    { name: 'Baby of Kajal', husbandOrFatherName: 'Raju Sharma', age: 0, village: 'Belwa', type: 'newborn', dob: daysAgo(3) }
  ];

  const createdBeneficiaries = [];
  for (const b of beneficiariesInput) {
    const doc = await Beneficiary.create({ ...b, ashaWorker: worker._id });
    createdBeneficiaries.push(doc);
  }

  await Beneficiary.findByIdAndUpdate(createdBeneficiaries[5]._id, { motherRef: createdBeneficiaries[4]._id });
  await Beneficiary.findByIdAndUpdate(createdBeneficiaries[10]._id, { motherRef: createdBeneficiaries[9]._id });

  const sampleVisits = [
    { bIdx: 0, type: 'ANC', visitNumber: 1, days: 6, bp: { systolic: 112, diastolic: 72, status: 'normal' }, weightKg: 49, hemoglobin: 11.4, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 0, type: 'ANC', visitNumber: 2, days: 2, bp: { systolic: 118, diastolic: 76, status: 'normal' }, weightKg: 51, hemoglobin: 11.6, meds: [{ name: 'IFA', quantity: 30, given: true }, { name: 'Calcium', quantity: 30, given: true }] },
    { bIdx: 1, type: 'ANC', visitNumber: 1, days: 5, bp: { systolic: 120, diastolic: 80, status: 'normal' }, weightKg: 52, hemoglobin: 10.4, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 2, type: 'ANC', visitNumber: 1, days: 4, bp: { systolic: 116, diastolic: 74, status: 'normal' }, weightKg: 50, hemoglobin: 11.1, meds: [{ name: 'TT Injection', quantity: 1, given: true }] },
    { bIdx: 3, type: 'ANC', visitNumber: 3, days: 3, bp: { systolic: 146, diastolic: 94, status: 'high' }, weightKg: 54, hemoglobin: 9.8, meds: [{ name: 'Calcium', quantity: 30, given: true }], dangerSigns: ['swelling'] },
    { bIdx: 4, type: 'PNC', visitNumber: 2, days: 3, bp: { systolic: 114, diastolic: 76, status: 'normal' }, weightKg: 48, hemoglobin: 10.8, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 5, type: 'HBNC', visitNumber: 2, days: 1, babyWeightKg: 2.3, temperatureC: 38.3, breastfeedingStatus: 'not_feeding', dangerSigns: ['baby_not_feeding', 'fever'] },
    { bIdx: 6, type: 'ANC', visitNumber: 3, days: 0, bp: { systolic: 152, diastolic: 98, status: 'high' }, weightKg: 53, hemoglobin: 6.8, dangerSigns: ['bleeding', 'severe_headache_blurred_vision'] },
    { bIdx: 7, type: 'ANC', visitNumber: 2, days: 2, bp: { systolic: 118, diastolic: 78, status: 'normal' }, weightKg: 51.5, hemoglobin: 11.2, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 8, type: 'ANC', visitNumber: 1, days: 6, bp: { systolic: 110, diastolic: 70, status: 'normal' }, weightKg: 47, hemoglobin: 10.5, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 9, type: 'PNC', visitNumber: 3, days: 5, bp: { systolic: 122, diastolic: 80, status: 'normal' }, weightKg: 50, hemoglobin: 11.3, meds: [{ name: 'Calcium', quantity: 30, given: true }] },
    { bIdx: 10, type: 'HBNC', visitNumber: 3, days: 4, babyWeightKg: 2.9, temperatureC: 36.8, breastfeedingStatus: 'exclusive', cordCare: 'clean_dry' },
    { bIdx: 11, type: 'ANC', visitNumber: 4, days: 1, bp: { systolic: 124, diastolic: 82, status: 'normal' }, weightKg: 57, hemoglobin: 11.8, meds: [{ name: 'Calcium', quantity: 30, given: true }] },
    { bIdx: 12, type: 'ANC', visitNumber: 2, days: 4, bp: { systolic: 130, diastolic: 84, status: 'normal' }, weightKg: 55, hemoglobin: 9.2, meds: [{ name: 'IFA', quantity: 60, given: true }] },
    { bIdx: 13, type: 'HBNC', visitNumber: 4, days: 2, babyWeightKg: 3.1, temperatureC: 36.9, breastfeedingStatus: 'exclusive', cordCare: 'clean_dry' },
    { bIdx: 14, type: 'HBNC', visitNumber: 1, days: 0, babyWeightKg: 2.7, temperatureC: 36.7, breastfeedingStatus: 'exclusive', cordCare: 'clean_dry' },
    { bIdx: 7, type: 'ANC', visitNumber: 1, days: 14, bp: { systolic: 112, diastolic: 74, status: 'normal' }, weightKg: 50, hemoglobin: 10.9, meds: [{ name: 'TT Injection', quantity: 1, given: true }] },
    { bIdx: 11, type: 'ANC', visitNumber: 3, days: 10, bp: { systolic: 120, diastolic: 80, status: 'normal' }, weightKg: 55.5, hemoglobin: 11.4, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 12, type: 'ANC', visitNumber: 1, days: 12, bp: { systolic: 126, diastolic: 82, status: 'normal' }, weightKg: 53, hemoglobin: 9.5, meds: [{ name: 'IFA', quantity: 30, given: true }] },
    { bIdx: 3, type: 'ANC', visitNumber: 2, days: 11, bp: { systolic: 132, diastolic: 86, status: 'normal' }, weightKg: 53, hemoglobin: 10.1, meds: [{ name: 'Calcium', quantity: 30, given: true }] }
  ];

  for (const sv of sampleVisits) {
    const risk = evaluateClinicalRisk({
      visitType: sv.type,
      bp: sv.bp,
      hemoglobin: sv.hemoglobin,
      temperatureC: sv.temperatureC,
      babyWeightKg: sv.babyWeightKg,
      breastfeedingStatus: sv.breastfeedingStatus,
      cordCare: sv.cordCare,
      dangerSigns: sv.dangerSigns || []
    });

    await Visit.create({
      beneficiary: createdBeneficiaries[sv.bIdx]._id,
      ashaWorker: worker._id,
      type: sv.type,
      visitNumber: sv.visitNumber,
      date: daysAgo(sv.days),
      bp: sv.bp || { systolic: null, diastolic: null, status: null },
      weightKg: sv.weightKg ?? null,
      hemoglobin: sv.hemoglobin ?? null,
      temperatureC: sv.temperatureC ?? null,
      babyWeightKg: sv.babyWeightKg ?? null,
      medicines: sv.meds || [],
      dangerSigns: sv.dangerSigns || [],
      dangerSignsChecked: !(sv.dangerSigns && sv.dangerSigns.length > 0),
      breastfeedingStatus: sv.breastfeedingStatus ?? null,
      cordCare: sv.cordCare ?? null,
      nextVisitDate: daysFromNow(14),
      rawTranscript: 'Seeded demo visit record',
      language: 'hi',
      status: 'synced',
      riskFlag: risk.riskFlag,
      riskReasons: risk.riskReasons,
      clientId: uuidv4()
    });
  }

  console.log(`[Seed] Created ASHA Worker: ${worker.name} (phone: ${demoPhone}) with ${createdBeneficiaries.length} beneficiaries and ${sampleVisits.length} visits.`);
  return { worker, skipped: false };
}

async function seedIfEmpty() {
  const count = await ASHAWorker.countDocuments();
  if (count === 0) {
    console.log('[Seed] Database is empty — auto-seeding demo ASHA worker & beneficiaries...');
    return seedData({ reset: false });
  }
  return { skipped: true };
}

if (require.main === module) {
  (async () => {
    await connectDB(env.MONGODB_URI);
    console.log('[Seed] Connected to MongoDB');
    await seedData({ reset: true });
    await mongoose.disconnect();
  })().catch((err) => {
    console.error('[Seed Error]', err);
    process.exit(1);
  });
}

module.exports = { seedData, seedIfEmpty };
