process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/asha-awaaz-test';
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'demo-fallback-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key_at_least_32_characters_long';
process.env.PORT = process.env.PORT || '5001';
process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
process.env.GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const { resolveRelativeDate, getTodayISTString } = require('../src/services/dateResolver');
const { matchBeneficiaries } = require('../src/services/nameMatcher');
const { evaluateClinicalRisk, detectImplausibleValues } = require('../src/services/riskEngine');
const { applyRuleBasedCorrection } = require('../src/services/fallbackExtractor');
const { loadAndValidateEnv } = require('../src/config/env');

describe('Core Backend Services Unit Tests', () => {
  test('env validation fails clearly when required variables are missing', () => {
    expect(() => loadAndValidateEnv({})).toThrow(/Environment configuration validation failed/);
  });

  test('dateResolver resolves relative Hindi dates in Asia/Kolkata', () => {
    const fixedNow = new Date('2026-11-15T23:45:00.000+05:30'); // Late night IST
    expect(getTodayISTString(fixedNow)).toBe('2026-11-15');
    expect(resolveRelativeDate('kal', fixedNow)).toBe('2026-11-16');
    expect(resolveRelativeDate('agle hafte', fixedNow)).toBe('2026-11-22');
    expect(resolveRelativeDate('15 din baad', fixedNow)).toBe('2026-11-30');
    expect(resolveRelativeDate('agle mahine ki paanch tarikh', fixedNow)).toBe('2026-12-05');
  });

  test('nameMatcher matches Devanagari & spelling variants and enforces disambiguation on duplicates', () => {
    const beneficiaries = [
      { _id: '1', name: 'Sunita Devi', husbandOrFatherName: 'Ramesh Yadav', village: 'Rampurwa', age: 24, type: 'pregnant' },
      { _id: '2', name: 'Sunita Devi', husbandOrFatherName: 'Manoj Mahto', village: 'Pipra', age: 27, type: 'pregnant' },
      { _id: '3', name: 'सविता देवी', husbandOrFatherName: 'विनोद सिंह', village: 'Rampurwa', age: 25, type: 'pregnant' }
    ];

    // Duplicate Sunita Devi -> must require disambiguation
    const dupRes = matchBeneficiaries('Sunitaa Devi', beneficiaries);
    expect(dupRes.status).toBe('ambiguous');
    expect(dupRes.disambiguationRequired).toBe(true);
    expect(dupRes.selectedBeneficiaryId).toBeNull();
    expect(dupRes.matches.length).toBe(2);

    // Village hint breaks tie
    const tieRes = matchBeneficiaries('Sunita Devi', beneficiaries, { villageHint: 'Pipra' });
    expect(tieRes.matches[0]._id).toBe('2');

    // Cross-script Roman -> Devanagari match
    const devRes = matchBeneficiaries('Savita Devi', beneficiaries);
    expect(devRes.status).toBe('exact');
    expect(devRes.selectedBeneficiaryId).toBe('3');
  });

  test('riskEngine flags high-risk and watch conditions accurately', () => {
    expect(evaluateClinicalRisk({ bp: { systolic: 162, diastolic: 112 } }).riskFlag).toBe('high');
    expect(evaluateClinicalRisk({ bp: { systolic: 142, diastolic: 92 } }).riskFlag).toBe('high');
    expect(evaluateClinicalRisk({ hemoglobin: 6.5 }).riskFlag).toBe('high');
    expect(evaluateClinicalRisk({ hemoglobin: 9.8 }).riskFlag).toBe('watch');
    expect(evaluateClinicalRisk({ temperatureC: 38.4 }).riskFlag).toBe('high');
    expect(evaluateClinicalRisk({ babyWeightKg: 2.1 }).riskFlag).toBe('high');
    expect(evaluateClinicalRisk({ dangerSigns: ['bleeding'] }).riskFlag).toBe('high');
    expect(evaluateClinicalRisk({ bp: { systolic: 118, diastolic: 76 }, hemoglobin: 11.5 }).riskFlag).toBe('none');
  });

  test('detectImplausibleValues flags impossible values', () => {
    expect(detectImplausibleValues({ bp: { systolic: 300, diastolic: 20 } }).length).toBeGreaterThan(0);
    expect(detectImplausibleValues({ bp: { systolic: 80, diastolic: 120 } }).length).toBeGreaterThan(0);
    expect(detectImplausibleValues({ hemoglobin: 45 }).length).toBeGreaterThan(0);
    expect(detectImplausibleValues({ temperatureC: 120 }).length).toBeGreaterThan(0);
    expect(detectImplausibleValues({ weightKg: 5, visitType: 'ANC' }).length).toBeGreaterThan(0);
  });

  test('applyRuleBasedCorrection updates only mentioned fields', () => {
    const draft = {
      patientName: 'Sunita Devi',
      visitType: 'ANC',
      visitNumber: 3,
      bp: { systolic: null, diastolic: null, status: 'normal' },
      medicines: [{ name: 'IFA', quantity: null, given: true }]
    };

    const c1 = applyRuleBasedCorrection(draft, 'nahi, BP 110/70 hai');
    expect(c1.bp.systolic).toBe(110);
    expect(c1.bp.diastolic).toBe(70);
    expect(c1.patientName).toBe('Sunita Devi');

    const c2 = applyRuleBasedCorrection(c1, 'iron ki goli 30 di');
    expect(c2.medicines[0].quantity).toBe(30);
    expect(c2.bp.systolic).toBe(110);
  });
});
