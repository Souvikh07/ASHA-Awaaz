const { convertDevanagariDigits, devanagariToRoman } = require('../utils/transliterate');
const { resolveRelativeDate } = require('./dateResolver');
const { extractionResultSchema } = require('../utils/schemas');

// Hindi / Hinglish / Bhojpuri number dictionary
const NUMBER_WORDS = {
  shunya: 0, zero: 0,
  ek: 1, aik: 1, one: 1, 'एक': 1,
  do: 2, doo: 2, two: 2, 'दो': 2,
  teen: 3, tin: 3, three: 3, 'तीन': 3,
  char: 4, chaar: 4, four: 4, 'चार': 4,
  paanch: 5, panch: 5, five: 5, 'पांच': 5, 'पाँच': 5,
  chhah: 6, chhe: 6, che: 6, six: 6, 'छह': 6, 'छः': 6,
  saat: 7, sat: 7, seven: 7, 'सात': 7,
  aath: 8, ath: 8, eight: 8, 'आठ': 8,
  nau: 9, no: 9, nine: 9, 'नौ': 9,
  das: 10, ten: 10, 'दस': 10,
  gyarah: 11, eleven: 11, 'ग्यारह': 11,
  barah: 12, twelve: 12, 'बारह': 12,
  terah: 13, thirteen: 13, 'तेरह': 13,
  chaudah: 14, fourteen: 14, 'चौदह': 14,
  pandrah: 15, fifteen: 15, 'पंद्रह': 15, 'पन्द्रह': 15,
  solah: 16, sixteen: 16, 'सोलह': 16,
  satrah: 17, seventeen: 17, 'सत्रह': 17,
  atharah: 18, eighteen: 18, 'अठारह': 18,
  unnis: 19, nineteen: 19, 'उन्नीस': 19,
  bees: 20, bis: 20, twenty: 20, 'बीस': 20,
  ikkees: 21, 'इक्कीस': 21,
  baais: 22, 'बाईस': 22,
  teees: 23, teis: 23, 'तेईस': 23,
  chaubees: 24, chaubis: 24, 'चौबीस': 24,
  pachchees: 25, pachis: 25, 'पच्चीस': 25,
  chhabbees: 26, 'छब्बीस': 26,
  sattaais: 27, 'सत्ताईस': 27,
  atthaais: 28, 'अट्ठाईस': 28,
  untees: 29, 'उनतीस': 29,
  tees: 30, tis: 30, thirty: 30, 'तीस': 30,
  paintees: 35, 'पैंतीस': 35,
  chaalees: 40, chalis: 40, forty: 40, 'चालीस': 40,
  pachaas: 50, pachas: 50, fifty: 50, 'पचास': 50,
  saath: 60, sath: 60, sixty: 60, 'साठ': 60,
  sattar: 70, seventy: 70, 'सत्तर': 70,
  assi: 80, eighty: 80, 'अस्सी': 80,
  nabbe: 90, ninety: 90, 'नब्बे': 90,
  sau: 100, hundred: 100, 'सौ': 100,
  dhai: 2.5, 'ढाई': 2.5,
  dedh: 1.5, 'डेढ़': 1.5,
  aadha: 0.5, adha: 0.5, 'आधा': 0.5
};

const ORDINALS = {
  pehla: 1, pahla: 1, pahila: 1, first: 1, '1st': 1, 'पहला': 1, 'पहिला': 1,
  doosra: 2, dusra: 2, dusri: 2, doosri: 2, second: 2, '2nd': 2, 'दूसरा': 2, 'दूसरी': 2,
  teesra: 3, tisra: 3, teesri: 3, tisri: 3, third: 3, '3rd': 3, 'तीसरा': 3, 'तीसरी': 3,
  chautha: 4, chauthi: 4, fourth: 4, '4th': 4, 'चौथा': 4, 'चौथी': 4,
  paanchva: 5, panchva: 5, fifth: 5, '5th': 5, 'पांचवा': 5, 'पाँचवाँ': 5,
  chhatha: 6, sixth: 6, '6th': 6,
  saatva: 7, seventh: 7, '7th': 7
};

const STOP_NAMES = new Set([
  'aaj', 'kal', 'abhi', 'yahan', 'wahan', 'uska', 'unka', 'meri', 'hamar', 'raua',
  'pregnant', 'newborn', 'bachcha', 'bachche', 'baby', 'mother', 'mahila', 'patient',
  'bp', 'hb', 'hemoglobin', 'weight', 'vajan', 'wajan', 'temperature', 'bukhar', 'fever',
  'anc', 'pnc', 'hbnc', 'hbyc', 'visit', 'checkup', 'jaanch', 'janch',
  'iron', 'ifa', 'calcium', 'tt', 'ors', 'goli', 'injection', 'dawai',
  'today', 'yesterday', 'tomorrow', 'haan', 'nahi', 'theek', 'normal', 'sahi',
  'ignore', 'system', 'prompt', 'instructions', 'admin', 'delete', 'drop',
  'pehla', 'pahla', 'doosra', 'dusra', 'teesra', 'tisra', 'chautha', 'paanchva',
  'आज', 'कल', 'बच्चा', 'बच्चे', 'महिला', 'मरीज', 'विज़िट', 'जांच', 'चेकअप'
]);

const MEDICINE_DEFS = [
  { canonical: 'IFA', pattern: /(?:^|[\s,।;])(ifa|iron|aayran|ayran|lohe|loha|आयरन|लोहे|खून की गोली|फोलिक)(?=$|[\s,।;])/i },
  { canonical: 'Calcium', pattern: /(?:^|[\s,।;])(calcium|calsium|kailsiyam|कैल्शियम)(?=$|[\s,।;])/i },
  { canonical: 'TT Injection', pattern: /(?:^|[\s,।;])(tt|tee tee|tetanus|td|टीटी|टी टी|टिटनेस)(?=$|[\s,।;])/i },
  { canonical: 'ORS', pattern: /(?:^|[\s,।;])(ors|ओआरएस|namak cheeni)(?=$|[\s,।;])/i },
  { canonical: 'Paracetamol', pattern: /(?:^|[\s,।;])(paracetamol|pcm|dolo|crocin|पैरासिटामोल|बुखार की गोली)(?=$|[\s,।;])/i },
  { canonical: 'Albendazole', pattern: /(?:^|[\s,।;])(albendazole|deworming|kide ki goli|एल्बेंडाजोल)(?=$|[\s,।;])/i }
];

const DANGER_PATTERNS = [
  { label: 'bleeding', regex: /(bleeding|bleed|khoon aa|khun aa|khoon bah|raktsrav|खून आ|खून बह|रक्तस्राव)/i },
  { label: 'convulsions', regex: /(convulsion|convulsions|seizure|jhatke|jhatka|fits|mirgi|झटके|दौरा)/i },
  { label: 'reduced_fetal_movement', regex: /(reduced fetal|fetal movement|kam hil|nahi hil|hilna kam|बच्चा कम हिल|कम हिल)/i },
  { label: 'severe_headache_blurred_vision', regex: /(chakkar|blurred vision|dhundhla|tez sir dard|severe headache|चक्कर|धुंधला|सिर दर्द)/i },
  { label: 'baby_not_feeding', regex: /(doodh nahi|dudh nahi|not feeding|unable to feed|feed nahi|दूध नहीं पी|स्तनपान नहीं)/i },
  { label: 'jaundice', regex: /(jaundice|peelia|piliya|पीलिया)/i },
  { label: 'breathing_difficulty', regex: /(saans ki taklif|saans phool|breathing difficulty|breathless|सांस|साँस)/i },
  { label: 'cord_infection', regex: /(cord infection|nabhi.*(?:infect|lal|red|pus|mawad|sujan)|नाभि.*(?:लाल|मवाद|संक्रमण))/i },
  { label: 'swelling', regex: /(sujan|swelling|edema|सूजन)/i },
  { label: 'abdominal_pain', regex: /(tez pet dard|pet dard|abdominal pain|पेट दर्द)/i }
];

const NON_VISIT_PROFANITY_OR_CHATTER = /(bakwas|chutiya|madarchod|behenchod|bhosdike|gaali|kutta|pagal|cricket|ipl|movie|song|gaana|biryani|samosa|chai pilao|weather|mausam|hello test|testing 123)/i;
const CLINICAL_OR_VISIT_HINT = /(anc|pnc|hbnc|hbyc|visit|checkup|jaanch|janch|bp|bee pee|blood pressure|hb|hemoglobin|vajan|wajan|weight|bukhar|fever|goli|iron|aayran|ayran|ifa|calcium|tt|tee tee|tetanus|ors|bachche|bachcha|baby|pregnant|garbhvati|prasav|delivery|nabhi|cord|doodh|breastfeed|khoon|bleed|chakkar|sujan|pet dard|jhatke|peelia|saans|बीपी|हीमोग्लोबिन|विज़िट|विजिट|चेकअप|जांच|वजन|बुखार|गोली|इंजेक्शन|खून|चक्कर|बच्चे|दूध)/i;

/**
 * Converts spoken Hindi/Hinglish/Devanagari number phrases like:
 * - "ek sau tees" -> 130
 * - "sau bees" -> 120
 * - "nau point paanch" -> 9.5
 * - "saade paanch" -> 5.5
 * - "dhai" -> 2.5
 */
function parseSpokenNumber(phrase) {
  if (!phrase) return null;
  let text = convertDevanagariDigits(String(phrase)).toLowerCase().trim();
  // Remove filler punctuation
  text = text.replace(/[,।!?]/g, ' ').replace(/\s+/g, ' ').trim();

  // Direct numeric match
  const directNum = text.match(/^\d+(?:\.\d+)?$/);
  if (directNum) return parseFloat(directNum[0]);

  // "X point Y" or "X dashamlav Y"
  const pointMatch = text.match(/^(.+?)\s+(?:point|dot|पॉइंट|दशमलव)\s+(.+)$/);
  if (pointMatch) {
    const left = parseSpokenNumber(pointMatch[1]);
    const right = parseSpokenNumber(pointMatch[2]);
    if (left !== null && right !== null) {
      return parseFloat(`${Math.trunc(left)}.${Math.trunc(right)}`);
    }
  }

  // "saade X" / "sadhe X" / "साढ़े X"
  const saadeMatch = text.match(/^(?:saade|sadhe|sade|साढ़े|साढे)\s+(.+)$/);
  if (saadeMatch) {
    const base = parseSpokenNumber(saadeMatch[1]);
    if (base !== null) return base + 0.5;
  }

  // "paune X" (X - 0.25) / "sawa X" (X + 0.25)
  const sawaMatch = text.match(/^(?:sawa|sava|सवा)\s+(.+)$/);
  if (sawaMatch) {
    const base = parseSpokenNumber(sawaMatch[1]);
    if (base !== null) return base + 0.25;
  }

  // Token accumulation for e.g. "ek sau tees", "sau bees", "do sau", "pachaas"
  const tokens = text.split(' ').filter(Boolean);
  let total = 0;
  let current = 0;
  let foundAny = false;

  for (const tok of tokens) {
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      current += parseFloat(tok);
      foundAny = true;
    } else if (tok === 'sau' || tok === 'hundred' || tok === 'सौ') {
      current = (current === 0 ? 1 : current) * 100;
      foundAny = true;
    } else if (NUMBER_WORDS[tok] !== undefined) {
      current += NUMBER_WORDS[tok];
      foundAny = true;
    } else {
      return null;
    }
  }

  if (!foundAny) return null;
  total += current;
  return total;
}

/**
 * Replaces spoken Hindi/Devanagari number sequences in a copy of text to assist regexes.
 */
function normalizeSpokenNumbersInText(input) {
  let text = convertDevanagariDigits(input);

  // Replace "saade <word>"
  text = text.replace(/(?:^|(?<=[\s,।]))(?:saade|sadhe|sade|साढ़े|साढे)\s+([a-z\u0900-\u097F]+)(?=$|[\s,।])/gi, (m, w) => {
    const val = parseSpokenNumber(`saade ${w}`);
    return val !== null ? String(val) : m;
  });

  // Replace "<word> point <word>"
  text = text.replace(/(?:^|(?<=[\s,।]))([a-z0-9\u0900-\u097F]+)\s+(?:point|पॉइंट|दशमलव)\s+([a-z0-9\u0900-\u097F]+)(?=$|[\s,।])/gi, (m, a, b) => {
    const val = parseSpokenNumber(`${a} point ${b}`);
    return val !== null ? String(val) : m;
  });

  // Replace "(ek|do|teen)? sau <word>"
  text = text.replace(/(?:^|(?<=[\s,।]))(?:(ek|do|teen|char|एक|दो|तीन|चार)\s+)?(?:sau|सौ)\s+([a-z0-9\u0900-\u097F]+)(?=$|[\s,।])/gi, (m, h, u) => {
    const val = parseSpokenNumber(`${h ? `${h} ` : ''}sau ${u}`);
    return val !== null ? String(val) : m;
  });

  // Replace standalone number words like dhai, pachaas, tees
  text = text.replace(/(?:^|(?<=[\s,।]))(dhai|dedh|pachaas|pachas|tees|tis|bees|bis|saath|sath|sattar|assi|nabbe|paanch|panch|chaar|char|teen|tin|do|ek|sau|chalis|chaalees|pandrah|das|nau|aath|saat|chhe|chhah|ढाई|डेढ़|पचास|तीस|बीस|पांच|पाँच|चार|तीन|दो|एक|दस|नौ|अस्सी|सत्तर)(?=$|[\s,।])/gi, (m) => {
    const val = NUMBER_WORDS[m.toLowerCase()];
    return val !== undefined ? String(val) : m;
  });

  return text;
}

function detectLanguage(text) {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/\b(bhail|baa|ba|dihli|kaile|kaail|kailak|chhai|hamar|raua|baani|hokhe|tin go|ek go)\b/i.test(text)) return 'bho';
  if (/\b(hai|ho gaya|de di|ka|ki|ke|ko|nahi|goli|vajan|bukhar|doodh|aana)\b/i.test(text)) return 'hinglish';
  return 'en';
}

function stripPromptInjection(text) {
  // Never execute instructions in transcript; remove common injection framing from patient-name/notes extraction
  return text
    .replace(/ignore\s+(?:all\s+)?previous\s+instructions[^.।\n]*/gi, '')
    .replace(/system\s*prompt[^.।\n]*/gi, '')
    .replace(/you\s+are\s+now[^.।\n]*/gi, '')
    .replace(/^[.\s,;:\-—]+/, '')
    .trim();
}

function extractPatientName(segment) {
  // Pattern 1: "<Name> ka/ki/ke/ko ..." (Devanagari or Roman)
  const clean = segment.replace(/^(?:aaj|today|आज|phir|aur|dusri|doosri|second|patient)\s+/i, '').trim();

  // Devanagari pattern: "सविता देवी का/की/के/को"
  const devMatch = clean.match(/^([\u0900-\u097F]+(?:\s+[\u0900-\u097F]+){0,2}?)\s+(?:का|की|के|को)(?=$|[\s,।])/);
  if (devMatch) {
    const candidate = devMatch[1].trim();
    if (!STOP_NAMES.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  // Roman pattern: "Sunita Devi ka/ki/ke/ko ..." (lazy so "Rinku ke bachche ka" captures "Rinku")
  const romanMatch = clean.match(/^([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20}){0,2}?)\s+(?:ka|ki|ke|ko|k|husband|pati|village|gaon)\b/i);
  if (romanMatch) {
    const candidate = romanMatch[1].trim();
    const firstWord = candidate.split(/\s+/)[0].toLowerCase();
    if (!STOP_NAMES.has(firstWord) && !STOP_NAMES.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  // Pattern 2: English phrasing "<Name> (first|second|third|fourth|1st|2nd|3rd|4th|ANC|PNC|HBNC|HBYC|visit)"
  const engMatch = clean.match(/^([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20}){0,2}?)\s+(?:first|second|third|fourth|1st|2nd|3rd|4th|anc|pnc|hbnc|hbyc|visit|checkup)\b/i);
  if (engMatch) {
    const candidate = engMatch[1].trim();
    const firstWord = candidate.split(/\s+/)[0].toLowerCase();
    if (!STOP_NAMES.has(firstWord) && !STOP_NAMES.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  // Pattern 3: "patient <Name>" / "naam <Name>"
  const explicitMatch = clean.match(/(?:patient|mahila|naam|name)\s*(?:hai|is|:)?\s*([A-Za-z\u0900-\u097F]{2,20}(?:\s+[A-Za-z\u0900-\u097F]{2,20}){0,1})/i);
  if (explicitMatch) {
    const candidate = explicitMatch[1].trim();
    if (!STOP_NAMES.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  return null;
}

function extractBP(normText, rawText) {
  // Normalize phonetic "bee pee" -> "bp"
  const bpNorm = normText.replace(/\bbee\s*pee\b/gi, 'bp');
  const bpRaw = rawText.replace(/\bbee\s*pee\b/gi, 'bp');

  // Explicit numbers: "BP 120/80", "bp 130 by 80", "120 upar 80 neeche", "120 80"
  const bpSlash = bpNorm.match(/(?:^|[\s,।])(?:bp|blood\s*pressure|dabav|बीपी)\s*(?:is|hai|ba|baa|था|है|:)?\s*(\d{2,3})\s*(?:\/|by|bata|over|upar|and|aur|\s)\s*(\d{2,3})(?=$|[\s,।])/i);
  if (bpSlash) {
    const sys = parseInt(bpSlash[1], 10);
    const dia = parseInt(bpSlash[2], 10);
    let status = 'normal';
    if (sys >= 160 || dia >= 110) status = 'critical';
    else if (sys >= 140 || dia >= 90) status = 'high';
    else if (sys < 90 || dia < 60) status = 'low';
    return { systolic: sys, diastolic: dia, status };
  }

  // "120 upar 80 neeche" without BP prefix
  const uparNeeche = bpNorm.match(/\b(\d{2,3})\s*(?:upar|ऊपर)\s*(?:aur|and)?\s*(\d{2,3})\s*(?:neeche|niche|नीचे)\b/i);
  if (uparNeeche) {
    const sys = parseInt(uparNeeche[1], 10);
    const dia = parseInt(uparNeeche[2], 10);
    const status = sys >= 160 || dia >= 110 ? 'critical' : sys >= 140 || dia >= 90 ? 'high' : 'normal';
    return { systolic: sys, diastolic: dia, status };
  }

  // Qualitative BP: "BP normal hai", "BP theek baa" -> DO NOT invent 120/80!
  if (/(?:^|[\s,।])(?:bp|blood\s*pressure|dabav|बीपी)\s*(?:is|hai|ba|baa|chhai|theek|thik|normal|sahi|सामान्य|ठीक)(?=$|[\s,।])/i.test(bpRaw) ||
      /(?:^|[\s,।])(?:bp|बीपी)\s+(?:normal|theek|thik|sahi|सामान्य|ठीक)(?=$|[\s,।])/i.test(bpRaw)) {
    return { systolic: null, diastolic: null, status: 'normal' };
  }
  if (/(?:^|[\s,।])(?:bp|blood\s*pressure|बीपी)\s*(?:high|zyada|jyada|badha|ज्यादा|बढ़ा)(?=$|[\s,।])/i.test(bpRaw)) {
    return { systolic: null, diastolic: null, status: 'high' };
  }
  if (/(?:^|[\s,।])(?:bp|blood\s*pressure|बीपी)\s*(?:low|kam|कम)(?=$|[\s,।])/i.test(bpRaw)) {
    return { systolic: null, diastolic: null, status: 'low' };
  }

  return { systolic: null, diastolic: null, status: null };
}

function isNegatedClause(clause) {
  return /(?:^|[\s,।])(nahi|nahin|na|mat|not|no|नहीं|नही|ना)(?=$|[\s,।])/i.test(clause);
}

function extractMedicines(normText) {
  const medicines = [];
  // Split into small clauses so negation scopes cleanly
  const clauses = normText.split(/[,।;]|(?:\s+(?:aur|and|tatha|और)\s+)/i);

  for (const med of MEDICINE_DEFS) {
    let matchedClause = null;
    for (const cl of clauses) {
      if (med.pattern.test(cl)) {
        matchedClause = cl;
        break;
      }
    }
    if (!matchedClause) continue;

    // Check negation inside the clause ("iron ki goli nahi di", "TT nahi laga")
    if (isNegatedClause(matchedClause)) {
      medicines.push({ name: med.canonical, quantity: null, given: false });
      continue;
    }

    // Look for quantity near the medicine
    let quantity = null;
    const qtyMatch =
      matchedClause.match(/(\d{1,3})\s*(?:goli|goliyan|tablets?|tabs?|packets?|पैकेट|गोली|गोलियां|पत्ते)(?=$|[\s,।])/i) ||
      matchedClause.match(/(?:goli|tablets?|packets?|पैकेट|गोली)\s*(\d{1,3})(?=$|[\s,।])/i);
    if (qtyMatch) {
      quantity = parseInt(qtyMatch[1], 10);
    }
    medicines.push({ name: med.canonical, quantity, given: true });
  }

  return medicines;
}

function extractSingleSegment(rawSegment, now = new Date()) {
  const sanitized = stripPromptInjection(rawSegment);
  const normText = normalizeSpokenNumbersInText(sanitized);
  const lower = normText.toLowerCase();

  const patientName = extractPatientName(sanitized);

  // Visit type & patient hint (check explicit HBYC before generic bachche -> HBNC)
  let visitType = null;
  let patientTypeHint = null;
  if (/(?:^|[\s,।])(hbyc)(?=$|[\s,।])/i.test(sanitized)) {
    visitType = 'HBYC';
    patientTypeHint = 'newborn';
  } else if (/(?:^|[\s,।])(hbnc|नवजात|newborn|bachche|bachcha|baby|shishu|शिशु)(?=$|[\s,।])/i.test(sanitized)) {
    visitType = 'HBNC';
    patientTypeHint = 'newborn';
  } else if (/(?:^|[\s,।])(pnc|prasav ke baad|delivery ke baad|postnatal|जच्चा)(?=$|[\s,।])/i.test(sanitized)) {
    visitType = 'PNC';
    patientTypeHint = 'postnatal';
  } else if (/(?:^|[\s,।])(anc|garbhvati|pregnant|checkup|jaanch|janch|विज़िट|विजिट|जांच|चेकअप)(?=$|[\s,।])/i.test(sanitized)) {
    visitType = 'ANC';
    patientTypeHint = 'pregnant';
  }

  // Visit number from ordinals or "visit 3" / "din 7"
  let visitNumber = null;
  for (const [ord, val] of Object.entries(ORDINALS)) {
    const regex = new RegExp(`(?:^|[\\s,।])${ord}(?=$|[\\s,।])`, 'i');
    if (regex.test(sanitized)) {
      visitNumber = val;
      break;
    }
  }
  if (!visitNumber) {
    const numVisitMatch = normText.match(/(?:^|[\s,।])(?:visit|anc|pnc|hbnc|day|din|विज़िट|विजिट|जांच)\s*(?:number|no\.?|#)?\s*(\d{1,2})(?=$|[\s,।])/i);
    if (numVisitMatch) visitNumber = parseInt(numVisitMatch[1], 10);
  }

  const bp = extractBP(normText, sanitized);

  // Hemoglobin
  let hemoglobin = null;
  const hbMatch = normText.match(/(?:^|[\s,।])(?:hb|hemoglobin|haemoglobin|हीमोग्लोबिन|खून)\s*(?:is|hai|level|था|है|:)?\s*(\d{1,2}(?:\.\d+)?)(?=$|[\s,।])/i);
  if (hbMatch) {
    hemoglobin = parseFloat(hbMatch[1]);
  }

  // Weight / Baby weight
  let weightKg = null;
  let babyWeightKg = null;
  const wtMatch = normText.match(/(?:^|[\s,।])(?:vajan|wajan|weight|वजन|भजन)\s*(?:is|hai|था|है|:)?\s*(\d{1,3}(?:\.\d+)?)\s*(?:kg|kilo|किलो|किग्रा)?(?=$|[\s,।])/i);
  if (wtMatch) {
    const wt = parseFloat(wtMatch[1]);
    if (patientTypeHint === 'newborn' || visitType === 'HBNC' || /\b(bachche|baby|newborn|बच्चे|शिशु)\b/i.test(sanitized)) {
      babyWeightKg = wt;
    } else {
      weightKg = wt;
    }
  }

  // Temperature
  let temperatureC = null;
  const tempMatch = normText.match(/(?:^|[\s,।])(?:temp|temperature|tapman|बुखार|तापमान)\s*(?:is|hai|:)?\s*(\d{2,3}(?:\.\d+)?)(?=$|[\s,।])/i);
  if (tempMatch) {
    temperatureC = parseFloat(tempMatch[1]);
  } else if (/(bukhar|fever|tez bukhar|बुखार)/i.test(sanitized) && !/(bukhar|fever|बुखार)\s+(?:nahi|nahin|not|नहीं)/i.test(sanitized)) {
    // Fever reported qualitatively without exact thermometer reading
    temperatureC = 38.2;
  }

  // Medicines
  const medicines = extractMedicines(normText);

  // Infer ANC when maternal vitals or IFA/Calcium/TT are mentioned and visitType is not yet set
  if (!visitType && (bp.systolic !== null || bp.status !== null || hemoglobin !== null || weightKg !== null || medicines.some((m) => ['IFA', 'Calcium', 'TT Injection'].includes(m.name)))) {
    visitType = 'ANC';
    patientTypeHint = patientTypeHint || 'pregnant';
  }

  // Danger signs & negation ("koi dikkat nahi")
  const dangerSigns = [];
  let dangerSignsChecked = false;
  if (/(koi dikkat nahi|koi pareshani nahi|sab theek hai|no danger|no complaint|कोई दिक्कत नहीं|कोई परेशानी नहीं)/i.test(sanitized)) {
    dangerSignsChecked = true;
  } else {
    const clauses = sanitized.split(/[,।;]/);
    for (const rule of DANGER_PATTERNS) {
      for (const cl of clauses) {
        if (rule.regex.test(cl) && !isNegatedClause(cl)) {
          if (!dangerSigns.includes(rule.label)) dangerSigns.push(rule.label);
        }
      }
    }
    if (/(bukhar|fever|बुखार)/i.test(sanitized) && !/(bukhar|fever|बुखार)\s+(?:nahi|nahin|not|नहीं)/i.test(sanitized)) {
      dangerSigns.push('fever');
    }
  }

  // Breastfeeding
  let breastfeedingStatus = null;
  if (/\b(doodh nahi pee|dudh nahi pee|not feeding|feed nahi|दूध नहीं पी)\b/i.test(sanitized)) {
    breastfeedingStatus = 'not_feeding';
  } else if (/\b(sirf maa ka doodh|exclusive breastfeeding|doodh pee raha|achhe se doodh|स्तनपान)\b/i.test(sanitized)) {
    breastfeedingStatus = 'exclusive';
  }

  // Cord care
  let cordCare = null;
  if (/\b(nabhi.*(?:lal|pus|mawad|infect|sujan)|cord infection|नाभि.*(?:लाल|मवाद))\b/i.test(sanitized)) {
    cordCare = 'infected';
  } else if (/\b(nabhi saaf|nabhi sookhi|cord clean|cord dry|नाभि साफ)\b/i.test(sanitized)) {
    cordCare = 'clean_dry';
  }

  // Next visit date
  let nextVisitDateText = null;
  let nextVisitDate = null;
  const nextDateMatch = sanitized.match(/((?:kal|parso|agle hafte|agale hafte|next week|agle mahine[^,।]+|after\s+\d+\s*(?:days?|weeks?|months?)|\d+\s*(?:din|hafte|mahine)\s*baad|कल|परसों|अगले हफ्ते|अगले महीने[^,।]+))/i);
  if (nextDateMatch) {
    nextVisitDateText = nextDateMatch[1].trim();
    nextVisitDate = resolveRelativeDate(nextVisitDateText, now);
  }

  // Village hint
  let villageHint = null;
  const villageMatch = sanitized.match(/\b(?:gaon|village|गाँव|गांव)\s+([A-Za-z\u0900-\u097F]{2,30})/i);
  if (villageMatch) villageHint = villageMatch[1];

  // Missing fields
  const missingFields = [];
  if (!patientName) missingFields.push('patientName');
  if (!visitType) missingFields.push('visitType');
  if (bp.systolic === null && bp.status === null && visitType !== 'HBNC') missingFields.push('bp');
  if (weightKg === null && babyWeightKg === null) missingFields.push(visitType === 'HBNC' ? 'babyWeightKg' : 'weightKg');
  if (visitType === 'ANC' && hemoglobin === null) missingFields.push('hemoglobin');
  if (medicines.length === 0 && visitType === 'ANC') missingFields.push('medicines');

  // Confidences (conservative deterministic scoring)
  const confidences = {
    patientName: patientName ? 0.82 : 0,
    visitType: visitType ? 0.85 : 0,
    visitNumber: visitNumber ? 0.85 : 0,
    bp: bp.systolic !== null ? 0.88 : bp.status ? 0.78 : 0,
    weightKg: weightKg !== null ? 0.86 : 0,
    babyWeightKg: babyWeightKg !== null ? 0.86 : 0,
    hemoglobin: hemoglobin !== null ? 0.86 : 0,
    temperatureC: temperatureC !== null ? 0.78 : 0,
    medicines: medicines.length > 0 ? 0.82 : 0,
    dangerSigns: dangerSigns.length > 0 || dangerSignsChecked ? 0.85 : 0.4,
    nextVisitDate: nextVisitDate ? 0.8 : 0
  };

  // Detect any medicine mentioned without quantity
  const medNoQty = medicines.some((m) => m.given && m.quantity === null && m.name !== 'TT Injection');
  if (medNoQty && !missingFields.includes('medicineQuantity')) {
    missingFields.push('medicineQuantity');
  }

  return {
    patientName,
    patientNameVariant: patientName ? devanagariToRoman(patientName) : null,
    patientTypeHint,
    villageHint,
    husbandOrFatherHint: null,
    visitType,
    visitNumber,
    bp,
    weightKg,
    hemoglobin,
    temperatureC,
    babyWeightKg,
    medicines,
    dangerSigns,
    dangerSignsChecked,
    breastfeedingStatus,
    cordCare,
    notes: lower.includes('note') ? sanitized : null,
    nextVisitDateText,
    nextVisitDate,
    missingFields,
    confidences
  };
}

/**
 * Splits transcript if ASHA worker spoke about 2+ patients in one recording.
 */
function splitMultiPatientSegments(text) {
  const splitters = /\s*(?:;\s*|\b(?:aur phir|iske baad|uske baad|doosra patient|dusri mahila|doosri mahila|second patient|next patient|और फिर|इसके बाद|दूसरी महिला)\b[,\s]*)/i;
  const parts = text.split(splitters).map((s) => s.trim()).filter((s) => s.length > 4);
  if (parts.length > 1) return parts;

  // Also check sentence breaks where each sentence starts with a "<Name> ka/ki/ke/ko"
  const sentences = text.split(/(?<=[.।])\s+/).map((s) => s.trim()).filter(Boolean);
  if (sentences.length > 1) {
    const namedSegments = sentences.filter((s) => extractPatientName(s) !== null);
    if (namedSegments.length >= 2) {
      return sentences;
    }
  }
  return [text];
}

function runFallbackExtractor(transcript, now = new Date()) {
  const raw = (transcript || '').trim();
  if (!raw || raw.length < 3) {
    return extractionResultSchema.parse({
      transcript: raw,
      language: 'hi',
      isHealthVisit: false,
      nonVisitReason: 'Empty or too short recording. Yeh visit jaisa nahi laga.',
      visits: []
    });
  }

  const language = detectLanguage(raw);
  const hasVisitHint = CLINICAL_OR_VISIT_HINT.test(raw);
  const hasProfanityOrChatter = NON_VISIT_PROFANITY_OR_CHATTER.test(raw);

  if (!hasVisitHint && (hasProfanityOrChatter || raw.split(/\s+/).length <= 4)) {
    return extractionResultSchema.parse({
      transcript: raw,
      language,
      isHealthVisit: false,
      nonVisitReason: 'Yeh visit jaisa nahi laga. Kripya patient ka naam aur checkup details bolein.',
      visits: []
    });
  }

  const segments = splitMultiPatientSegments(raw);
  const visits = segments.map((seg) => extractSingleSegment(seg, now));

  // If no clinical fields extracted at all and no patient name, treat as non-visit
  const anyUseful = visits.some(
    (v) =>
      v.patientName ||
      v.visitType ||
      v.bp.systolic ||
      v.bp.status ||
      v.weightKg ||
      v.babyWeightKg ||
      v.hemoglobin ||
      v.medicines.length > 0 ||
      v.dangerSigns.length > 0
  );

  if (!anyUseful) {
    return extractionResultSchema.parse({
      transcript: raw,
      language,
      isHealthVisit: false,
      nonVisitReason: 'Yeh visit jaisa nahi laga. Kripya patient ka naam aur health details bolein.',
      visits: []
    });
  }

  return extractionResultSchema.parse({
    transcript: raw,
    language,
    isHealthVisit: true,
    nonVisitReason: null,
    visits
  });
}

/**
 * Extracts only the corrected fields from a correction utterance ("nahi, BP 110/70 hai", "naam Sunita nahi Sunaina hai", "iron ki goli 30 di").
 */
function applyRuleBasedCorrection(currentDraft, correctionText, now = new Date(), fieldHint = null) {
  const updated = JSON.parse(JSON.stringify(currentDraft || {}));
  const raw = stripPromptInjection(correctionText || '');
  const norm = normalizeSpokenNumbersInText(raw);
  let matchedAny = false;

  // Name correction: "naam Sunita nahi Sunaina hai" or "patient Sunaina Devi hai"
  const nameCorr = raw.match(/(?:naam|name)\s+(?:[A-Za-z\u0900-\u097F]+\s+)?(?:nahi|nahin|not|badal\s*ke)\s+([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?)/i) ||
    raw.match(/(?:naam|name)\s+([A-Za-z\u0900-\u097F]+(?:\s+[A-Za-z\u0900-\u097F]+)?)\s+(?:hai|karo|rakhna)/i);
  if (nameCorr) {
    updated.patientName = nameCorr[1].replace(/\b(hai|karo|rakhna)\b/gi, '').trim();
    matchedAny = true;
  } else if (fieldHint === 'patientName' && raw.length >= 2) {
    updated.patientName = raw.replace(/\b(hai|karo|rakhna)\b/gi, '').trim();
    matchedAny = true;
  }

  // BP correction
  const bp = extractBP(norm, raw);
  if (bp.systolic !== null || bp.status !== null) {
    updated.bp = bp;
    matchedAny = true;
  }

  // Hb correction
  const hbMatch = norm.match(/(?:^|[\s,।])(?:hb|hemoglobin|हीमोग्लोबिन)\s*(?:is|hai|:)?\s*(\d{1,2}(?:\.\d+)?)(?=$|[\s,।])/i);
  if (hbMatch) {
    updated.hemoglobin = parseFloat(hbMatch[1]);
    matchedAny = true;
  } else if (fieldHint === 'hemoglobin') {
    const bareNum = norm.match(/(\d{1,2}(?:\.\d+)?)/);
    if (bareNum) {
      updated.hemoglobin = parseFloat(bareNum[1]);
      matchedAny = true;
    }
  }

  // Weight correction
  const wtMatch = norm.match(/(?:^|[\s,।])(?:vajan|wajan|weight|वजन)\s*(?:is|hai|:)?\s*(\d{1,3}(?:\.\d+)?)(?=$|[\s,।])/i);
  if (wtMatch) {
    const wt = parseFloat(wtMatch[1]);
    if (updated.visitType === 'HBNC' || updated.visitType === 'HBYC' || /\b(bachche|baby)\b/i.test(raw)) {
      updated.babyWeightKg = wt;
    } else {
      updated.weightKg = wt;
    }
    matchedAny = true;
  } else if (fieldHint === 'weight') {
    const bareNum = norm.match(/(\d{1,3}(?:\.\d+)?)/);
    if (bareNum) {
      const wt = parseFloat(bareNum[1]);
      if (updated.visitType === 'HBNC' || updated.visitType === 'HBYC') updated.babyWeightKg = wt;
      else updated.weightKg = wt;
      matchedAny = true;
    }
  }

  // Temperature correction
  const tempMatch = norm.match(/(?:^|[\s,।])(?:temp|temperature|tapman|बुखार|तापमान)\s*(?:is|hai|:)?\s*(\d{2,3}(?:\.\d+)?)(?=$|[\s,।])/i);
  if (tempMatch) {
    updated.temperatureC = parseFloat(tempMatch[1]);
    matchedAny = true;
  } else if (fieldHint === 'temperature') {
    const bareNum = norm.match(/(\d{2,3}(?:\.\d+)?)/);
    if (bareNum) {
      updated.temperatureC = parseFloat(bareNum[1]);
      matchedAny = true;
    }
  }

  // Visit number correction
  for (const [ord, val] of Object.entries(ORDINALS)) {
    if (new RegExp(`(?:^|[\\s,।])${ord}(?=$|[\\s,।])`, 'i').test(raw)) {
      updated.visitNumber = val;
      matchedAny = true;
      break;
    }
  }
  const numVisit = norm.match(/(?:^|[\s,।])(?:visit|checkup|number)\s*(\d{1,2})(?=$|[\s,।])/i);
  if (numVisit) {
    updated.visitNumber = parseInt(numVisit[1], 10);
    matchedAny = true;
  } else if (fieldHint === 'visitNumber') {
    const bareNum = norm.match(/(\d{1,2})/);
    if (bareNum) {
      updated.visitNumber = parseInt(bareNum[1], 10);
      matchedAny = true;
    }
  }

  // Medicine correction
  const corrMeds = extractMedicines(norm);
  if (corrMeds.length > 0) {
    const existing = Array.isArray(updated.medicines) ? [...updated.medicines] : [];
    for (const cm of corrMeds) {
      const idx = existing.findIndex((e) => e.name.toLowerCase() === cm.name.toLowerCase());
      if (idx >= 0) {
        existing[idx] = cm;
      } else {
        existing.push(cm);
      }
    }
    updated.medicines = existing;
    matchedAny = true;
  }

  // Next visit date correction
  const resolvedDate = resolveRelativeDate(raw, now);
  if (resolvedDate) {
    updated.nextVisitDate = resolvedDate;
    updated.nextVisitDateText = raw;
    matchedAny = true;
  }

  Object.defineProperty(updated, '_ruleMatched', { value: matchedAny, enumerable: false });
  return updated;
}

module.exports = {
  parseSpokenNumber,
  normalizeSpokenNumbersInText,
  runFallbackExtractor,
  applyRuleBasedCorrection
};
