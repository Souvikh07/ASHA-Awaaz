const DISCLAIMER =
  'Decision support only — this is not a medical diagnosis. Refer to ANM/MO at PHC/CHC for clinical evaluation.';

const HIGH_RISK_DANGER_PATTERNS = [
  { key: 'bleeding', label: 'Vaginal bleeding / Khoon aana', pattern: /(bleed|bleeding|khoon|khun|raktsrav|रक्तस्राव|खून आ|खून बह)/i },
  { key: 'convulsions', label: 'Convulsions / Jhatke / Seizures', pattern: /(convulsion|seizure|jhatke|jhatka|mirgi|fits|झटके|दौरा)/i },
  { key: 'reduced_fetal_movement', label: 'Reduced fetal movement / Bachcha kam hilna', pattern: /(reduced fetal|fetal movement|kam hil|nahi hil|hilna kam|बच्चा कम हिल|कम हिल)/i },
  { key: 'severe_headache_blurred_vision', label: 'Severe headache / Blurred vision / Chakkar', pattern: /(blurred vision|dhundhla|tez sir dard|severe headache|chakkar|चक्कर|धुंधला|तेज सिर दर्द)/i },
  { key: 'baby_not_feeding', label: 'Newborn not feeding / Doodh nahi pee raha', pattern: /(not feeding|unable to feed|doodh nahi|dudh nahi|feed nahi|स्तनपान नहीं|दूध नहीं पी)/i },
  { key: 'jaundice', label: 'Jaundice / Peelia', pattern: /(jaundice|peelia|piliya|yellow|पीलिया)/i },
  { key: 'breathing_difficulty', label: 'Breathing difficulty / Saans ki taklif', pattern: /(breathing|breathless|saans|sans|dyspnea|सांस|साँस)/i },
  { key: 'cord_infection', label: 'Umbilical cord infection / Nabhi mein infection', pattern: /(cord infection|nabhi.*(?:lal|red|pus|mawad|infect|sujan)|नाभि.*(?:संक्रमण|लाल|मवाद|पस))/i }
];

/**
 * Checks extracted values for physiological plausibility (returns warnings, never silently saves implausible data).
 */
function detectImplausibleValues(visit) {
  const warnings = [];
  if (!visit) return warnings;

  const bp = visit.bp || {};
  if (bp.systolic !== null && bp.systolic !== undefined && bp.diastolic !== null && bp.diastolic !== undefined) {
    if (bp.systolic <= bp.diastolic) {
      warnings.push({
        field: 'bp',
        message: `Implausible BP (${bp.systolic}/${bp.diastolic}): systolic must be higher than diastolic. Please verify.`
      });
    }
    if (bp.systolic > 200 || bp.systolic < 60 || bp.diastolic > 150 || bp.diastolic < 30) {
      warnings.push({
        field: 'bp',
        message: `Suspicious BP value (${bp.systolic}/${bp.diastolic}). क्या यह सही है? Please confirm before saving.`
      });
    }
  }

  if (visit.hemoglobin !== null && visit.hemoglobin !== undefined) {
    if (visit.hemoglobin < 2 || visit.hemoglobin > 22) {
      warnings.push({
        field: 'hemoglobin',
        message: `Suspicious Hemoglobin (${visit.hemoglobin} g/dL). क्या यह सही है?`
      });
    }
  }

  if (visit.weightKg !== null && visit.weightKg !== undefined) {
    const isBaby = visit.visitType === 'HBNC' || visit.type === 'HBNC' || visit.patientTypeHint === 'newborn';
    if (!isBaby && (visit.weightKg < 30 || visit.weightKg > 180)) {
      warnings.push({
        field: 'weightKg',
        message: `Suspicious adult weight (${visit.weightKg} kg < 30 kg). क्या यह सही है?`
      });
    }
  }

  if (visit.babyWeightKg !== null && visit.babyWeightKg !== undefined) {
    if (visit.babyWeightKg < 0.5 || visit.babyWeightKg > 12) {
      warnings.push({
        field: 'babyWeightKg',
        message: `Suspicious newborn weight (${visit.babyWeightKg} kg). Expected 0.5–12 kg.`
      });
    }
  }

  if (visit.temperatureC !== null && visit.temperatureC !== undefined) {
    if (visit.temperatureC < 32 || visit.temperatureC > 43) {
      warnings.push({
        field: 'temperatureC',
        message: `Suspicious temperature (${visit.temperatureC}°C). If spoken in Fahrenheit (e.g. 101°F), please verify in °C.`
      });
    }
  }

  return warnings;
}

/**
 * Deterministic rule-based clinical safety / risk evaluation.
 */
function evaluateClinicalRisk(visit) {
  const highReasons = [];
  const watchReasons = [];

  if (!visit) {
    return {
      riskFlag: 'none',
      riskReasons: [],
      referralSuggested: false,
      referralMessage: null,
      disclaimer: DISCLAIMER
    };
  }

  const bp = visit.bp || {};
  if (bp.systolic !== null && bp.systolic !== undefined && bp.diastolic !== null && bp.diastolic !== undefined) {
    // Only apply risk thresholds on plausible values
    if (bp.systolic > bp.diastolic && bp.systolic <= 260 && bp.diastolic <= 160) {
      if (bp.systolic >= 160 || bp.diastolic >= 110) {
        highReasons.push(`Critical BP (${bp.systolic}/${bp.diastolic} mmHg) — immediate PHC/CHC referral`);
      } else if (bp.systolic >= 140 || bp.diastolic >= 90) {
        highReasons.push(`High BP (${bp.systolic}/${bp.diastolic} mmHg ≥ 140/90)`);
      }
    }
  } else if (bp.status === 'critical') {
    highReasons.push('Critical BP reported');
  } else if (bp.status === 'high') {
    highReasons.push('High BP reported');
  }

  if (visit.hemoglobin !== null && visit.hemoglobin !== undefined && visit.hemoglobin >= 1 && visit.hemoglobin <= 25) {
    if (visit.hemoglobin < 7) {
      highReasons.push(`Severe Anemia (Hb ${visit.hemoglobin} g/dL < 7)`);
    } else if (visit.hemoglobin < 11) {
      watchReasons.push(`Low Hemoglobin (Hb ${visit.hemoglobin} g/dL < 11)`);
    }
  }

  if (visit.temperatureC !== null && visit.temperatureC !== undefined && visit.temperatureC >= 30 && visit.temperatureC <= 44) {
    if (visit.temperatureC >= 38) {
      highReasons.push(`High Fever (${visit.temperatureC}°C ≥ 38°C)`);
    } else if (visit.temperatureC >= 37.5) {
      watchReasons.push(`Mild Fever (${visit.temperatureC}°C)`);
    }
  }

  if (visit.babyWeightKg !== null && visit.babyWeightKg !== undefined && visit.babyWeightKg >= 0.4 && visit.babyWeightKg <= 15) {
    if (visit.babyWeightKg < 2.5) {
      highReasons.push(`Low Birth Weight (${visit.babyWeightKg} kg < 2.5 kg)`);
    }
  }

  if (visit.breastfeedingStatus === 'not_feeding' || visit.breastfeedingStatus === 'difficulty') {
    highReasons.push('Newborn feeding difficulty / not feeding');
  }

  if (visit.cordCare === 'infected' || visit.cordCare === 'redness_discharge') {
    highReasons.push('Umbilical cord infection / redness');
  }

  const dangerSigns = Array.isArray(visit.dangerSigns) ? visit.dangerSigns : [];
  for (const sign of dangerSigns) {
    let matched = false;
    for (const rule of HIGH_RISK_DANGER_PATTERNS) {
      if (rule.pattern.test(sign) || sign === rule.key) {
        if (!highReasons.includes(rule.label)) highReasons.push(rule.label);
        matched = true;
      }
    }
    if (!matched && sign && sign.trim()) {
      highReasons.push(`Danger sign: ${sign.trim()}`);
    }
  }

  const riskFlag = highReasons.length > 0 ? 'high' : watchReasons.length > 0 ? 'watch' : 'none';
  const riskReasons = [...highReasons, ...watchReasons];
  const referralSuggested = riskFlag === 'high';

  return {
    riskFlag,
    riskReasons,
    referralSuggested,
    referralMessage: referralSuggested
      ? 'High-risk signs detected. तुरंत ANM या अस्पताल को सूचित करें (Refer to PHC/CHC immediately).'
      : riskFlag === 'watch'
      ? 'Watch closely and follow up at PHC/sub-center.'
      : null,
    disclaimer: DISCLAIMER
  };
}

module.exports = {
  DISCLAIMER,
  HIGH_RISK_DANGER_PATTERNS,
  detectImplausibleValues,
  evaluateClinicalRisk
};
