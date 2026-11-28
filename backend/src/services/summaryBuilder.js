function ordinalHindiDevanagari(num) {
  if (!num) return '';
  const map = { 1: 'पहली', 2: 'दूसरी', 3: 'तीसरी', 4: 'चौथी', 5: 'पांचवीं' };
  return map[num] || `${num}वीं`;
}

function ordinalEnglish(num) {
  if (!num) return '';
  const map = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th' };
  return map[num] || `${num}th`;
}

function formatMedicinesShort(medicines, lang) {
  if (!Array.isArray(medicines) || medicines.length === 0) return '';
  const given = medicines.filter((m) => m.given !== false);
  if (given.length === 0) return '';
  const mapHi = {
    IFA: 'आयरन की गोली',
    Calcium: 'कैल्शियम',
    'TT Injection': 'TT का इंजेक्शन',
    ORS: 'ORS',
    Paracetamol: 'पैरासिटामोल',
    Albendazole: 'एल्बेंडाजोल'
  };
  const names = given.slice(0, 2).map((m) => {
    const label = lang === 'en' ? m.name : mapHi[m.name] || m.name;
    return m.quantity ? `${label} (${m.quantity})` : label;
  });
  if (lang === 'en') return `${names.join(', ')} given.`;
  return `${names.join(', ')} दी।`;
}

/**
 * Generates a short (~25 words max) spoken read-back summary in Hindi (Devanagari) or English.
 */
function buildReadbackSummary(visit, riskResult, preferredLanguage = 'hi', disambiguationNeeded = false) {
  if (!visit) {
    return preferredLanguage === 'en'
      ? 'Could not hear clearly, please speak again.'
      : 'आवाज़ साफ़ नहीं आई, फिर बोलिए।';
  }

  const isEn = preferredLanguage === 'en';
  const name = visit.patientName || (isEn ? 'Patient' : 'महिला');
  const vType = visit.visitType || 'ANC';
  const vNum = visit.visitNumber
    ? isEn
      ? `${ordinalEnglish(visit.visitNumber)} `
      : `${ordinalHindiDevanagari(visit.visitNumber)} `
    : '';

  const bp = visit.bp || {};
  let bpPart = '';
  if (bp.systolic && bp.diastolic) {
    bpPart = isEn ? `BP ${bp.systolic}/${bp.diastolic}.` : `बीपी ${bp.systolic}/${bp.diastolic},`;
  } else if (bp.status === 'normal') {
    bpPart = isEn ? 'BP normal.' : 'बीपी सामान्य,';
  } else if (bp.status === 'high') {
    bpPart = isEn ? 'BP high.' : 'बीपी ज़्यादा है,';
  }

  const medPart = formatMedicinesShort(visit.medicines, preferredLanguage);
  const hbPart =
    visit.hemoglobin !== null && visit.hemoglobin !== undefined ? `Hb ${visit.hemoglobin},` : '';
  const wtPart =
    visit.babyWeightKg !== null && visit.babyWeightKg !== undefined
      ? isEn
        ? `Baby weight ${visit.babyWeightKg} kg.`
        : `शिशु वजन ${visit.babyWeightKg} किलो,`
      : visit.weightKg !== null && visit.weightKg !== undefined
      ? isEn
        ? `Weight ${visit.weightKg} kg.`
        : `वजन ${visit.weightKg} किलो,`
      : '';

  const riskWarning =
    riskResult && riskResult.riskFlag === 'high'
      ? isEn
        ? 'Danger signs detected! Inform ANM or hospital immediately.'
        : 'तुरंत ANM या अस्पताल को सूचित करें।'
      : '';

  const promptEnd = !visit.patientName
    ? isEn
      ? 'Who was the patient?'
      : 'किस महिला का विज़िट था?'
    : disambiguationNeeded
    ? isEn
      ? 'Multiple matches found, please select.'
      : 'एक से ज़्यादा नाम मिले, सही महिला चुनें।'
    : isEn
    ? 'Is this correct?'
    : 'सही है?';

  const header = isEn
    ? `${name}, ${vNum}${vType} visit.`
    : `${name}, ${vNum}जांच (${vType}),`;

  const parts = [header, bpPart, wtPart, hbPart, medPart, riskWarning, promptEnd].filter(Boolean);
  const joined = parts.join(' ').replace(/,\s*।/g, '।').replace(/\s+/g, ' ').trim();
  const words = joined.split(' ');
  if (words.length > 32) {
    return `${words.slice(0, 26).join(' ')} ${promptEnd}`;
  }
  return joined;
}

module.exports = { buildReadbackSummary };
