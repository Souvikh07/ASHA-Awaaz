/**
 * Client-side mirror of backend riskEngine.js for instant live feedback during manual form edits.
 */
export function evaluateDraftLive(visit) {
  const highReasons = [];
  const watchReasons = [];
  const warnings = [];

  if (!visit) {
    return {
      risk: { riskFlag: 'none', riskReasons: [] },
      warnings: []
    };
  }

  const bp = visit.bp || {};
  const sys = bp.systolic !== '' && bp.systolic !== null && bp.systolic !== undefined ? Number(bp.systolic) : null;
  const dia = bp.diastolic !== '' && bp.diastolic !== null && bp.diastolic !== undefined ? Number(bp.diastolic) : null;

  if (sys !== null && dia !== null) {
    if (sys <= dia) {
      warnings.push({
        field: 'bp',
        message: `Implausible BP (${sys}/${dia}): systolic must be higher than diastolic.`
      });
    } else if (sys > 260 || sys < 50 || dia > 160 || dia < 30) {
      warnings.push({
        field: 'bp',
        message: `Suspicious BP value (${sys}/${dia}). Please verify.`
      });
    } else if (sys >= 160 || dia >= 110) {
      highReasons.push(`Critical BP (${sys}/${dia} mmHg) — immediate PHC/CHC referral`);
    } else if (sys >= 140 || dia >= 90) {
      highReasons.push(`High BP (${sys}/${dia} mmHg ≥ 140/90)`);
    }
  } else if (bp.status === 'critical') {
    highReasons.push('Critical BP reported');
  } else if (bp.status === 'high') {
    highReasons.push('High BP reported');
  }

  const hb = visit.hemoglobin !== '' && visit.hemoglobin !== null && visit.hemoglobin !== undefined ? Number(visit.hemoglobin) : null;
  if (hb !== null) {
    if (hb < 2 || hb > 22) {
      warnings.push({
        field: 'hemoglobin',
        message: `Suspicious Hemoglobin (${hb} g/dL). Expected 2–22 g/dL.`
      });
    } else if (hb < 7) {
      highReasons.push(`Severe Anemia (Hb ${hb} g/dL < 7)`);
    } else if (hb < 11) {
      watchReasons.push(`Low Hemoglobin (Hb ${hb} g/dL < 11)`);
    }
  }

  const temp = visit.temperatureC !== '' && visit.temperatureC !== null && visit.temperatureC !== undefined ? Number(visit.temperatureC) : null;
  if (temp !== null) {
    if (temp < 32 || temp > 43) {
      warnings.push({
        field: 'temperatureC',
        message: `Suspicious temperature (${temp}°C). Expected 32–43°C.`
      });
    } else if (temp >= 38) {
      highReasons.push(`High Fever (${temp}°C ≥ 38°C)`);
    } else if (temp >= 37.5) {
      watchReasons.push(`Mild Fever (${temp}°C)`);
    }
  }

  const babyWt = visit.babyWeightKg !== '' && visit.babyWeightKg !== null && visit.babyWeightKg !== undefined ? Number(visit.babyWeightKg) : null;
  if (babyWt !== null) {
    if (babyWt < 0.5 || babyWt > 12) {
      warnings.push({
        field: 'babyWeightKg',
        message: `Suspicious newborn weight (${babyWt} kg). Expected 0.5–12 kg.`
      });
    } else if (babyWt < 2.5) {
      highReasons.push(`Low Birth Weight (${babyWt} kg < 2.5 kg)`);
    }
  }

  const adultWt = visit.weightKg !== '' && visit.weightKg !== null && visit.weightKg !== undefined ? Number(visit.weightKg) : null;
  const isBaby = visit.visitType === 'HBNC' || visit.visitType === 'HBYC';
  if (adultWt !== null && !isBaby && (adultWt < 25 || adultWt > 180)) {
    warnings.push({
      field: 'weightKg',
      message: `Suspicious adult weight (${adultWt} kg). Please verify.`
    });
  }

  if (visit.breastfeedingStatus === 'not_feeding' || visit.breastfeedingStatus === 'difficulty') {
    highReasons.push('Newborn feeding difficulty / not feeding');
  }
  if (visit.cordCare === 'infected' || visit.cordCare === 'redness_discharge') {
    highReasons.push('Umbilical cord infection / redness');
  }

  for (const sign of visit.dangerSigns || []) {
    if (sign && String(sign).trim()) {
      highReasons.push(`Danger sign: ${String(sign).trim()}`);
    }
  }

  const riskFlag = highReasons.length > 0 ? 'high' : watchReasons.length > 0 ? 'watch' : 'none';
  return {
    risk: {
      riskFlag,
      riskReasons: [...highReasons, ...watchReasons]
    },
    warnings
  };
}
