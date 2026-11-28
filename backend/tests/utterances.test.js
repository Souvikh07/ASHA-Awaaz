const utterances = require('./fixtures/utterances.json');
const { runFallbackExtractor } = require('../src/services/fallbackExtractor');
const { extractionResultSchema } = require('../src/utils/schemas');
const { evaluateClinicalRisk, detectImplausibleValues } = require('../src/services/riskEngine');

describe('Utterances Fixture Suite (45+ Hindi, Bhojpuri, Hinglish, English & Edge cases)', () => {
  const fixedNow = new Date('2026-11-15T10:00:00.000+05:30');

  test('has at least 40 labeled utterances', () => {
    expect(utterances.length).toBeGreaterThanOrEqual(40);
  });

  test.each(utterances)('$id ($category): parses & validates against Zod schema', (tc) => {
    const result = runFallbackExtractor(tc.utterance, fixedNow);
    const parsed = extractionResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);

    expect(result.isHealthVisit).toBe(tc.expected.isHealthVisit);
    expect(result.visits.length).toBe(tc.expected.visitCount);

    if (!tc.expected.isHealthVisit) return;

    const first = result.visits[0];
    if (tc.expected.patientName !== undefined) {
      expect(first.patientName).toBe(tc.expected.patientName);
    }
    if (tc.expected.secondPatientName !== undefined) {
      expect(result.visits[1].patientName).toBe(tc.expected.secondPatientName);
    }
    if (tc.expected.visitType !== undefined) {
      expect(first.visitType).toBe(tc.expected.visitType);
    }
    if (tc.expected.visitNumber !== undefined) {
      expect(first.visitNumber).toBe(tc.expected.visitNumber);
    }
    if (tc.expected.bpStatus !== undefined) {
      expect(first.bp.status).toBe(tc.expected.bpStatus);
    }
    if (tc.expected.bpSystolic !== undefined) {
      expect(first.bp.systolic).toBe(tc.expected.bpSystolic);
    }
    if (tc.expected.bpDiastolic !== undefined) {
      expect(first.bp.diastolic).toBe(tc.expected.bpDiastolic);
    }
    if (tc.expected.weightKg !== undefined) {
      expect(first.weightKg).toBe(tc.expected.weightKg);
    }
    if (tc.expected.babyWeightKg !== undefined) {
      expect(first.babyWeightKg).toBe(tc.expected.babyWeightKg);
    }
    if (tc.expected.hemoglobin !== undefined) {
      expect(first.hemoglobin).toBe(tc.expected.hemoglobin);
    }
    if (tc.expected.temperatureC !== undefined) {
      expect(first.temperatureC).toBe(tc.expected.temperatureC);
    }
    if (tc.expected.breastfeedingStatus !== undefined) {
      expect(first.breastfeedingStatus).toBe(tc.expected.breastfeedingStatus);
    }
    if (tc.expected.cordCare !== undefined) {
      expect(first.cordCare).toBe(tc.expected.cordCare);
    }
    if (tc.expected.dangerSignsChecked !== undefined) {
      expect(first.dangerSignsChecked).toBe(tc.expected.dangerSignsChecked);
    }
    if (tc.expected.dangerSignsMin !== undefined) {
      expect(first.dangerSigns.length).toBeGreaterThanOrEqual(tc.expected.dangerSignsMin);
    }
    if (tc.expected.hasNextVisitDate) {
      expect(first.nextVisitDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    if (tc.expected.medicines) {
      for (const expectedMed of tc.expected.medicines) {
        const found = first.medicines.find((m) => m.name === expectedMed.name);
        expect(found).toBeDefined();
        expect(found.given).toBe(expectedMed.given);
        if (expectedMed.quantity !== undefined) {
          expect(found.quantity).toBe(expectedMed.quantity);
        }
      }
    }
    if (tc.expected.riskFlag !== undefined) {
      const risk = evaluateClinicalRisk(first);
      expect(risk.riskFlag).toBe(tc.expected.riskFlag);
    }
    if (tc.expected.implausible) {
      const warnings = detectImplausibleValues(first);
      expect(warnings.length).toBeGreaterThan(0);
    }
  });
});
