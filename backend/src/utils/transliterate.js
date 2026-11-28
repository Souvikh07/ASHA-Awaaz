const DEVANAGARI_DIGITS = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9'
};

const DEVANAGARI_VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'अं': 'an', 'अः': 'ah'
};

const DEVANAGARI_MATRAS = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': ''
};

const DEVANAGARI_CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
  'क्ष': 'ksh', 'त्र': 'tr', 'ज्ञ': 'gy'
};

function convertDevanagariDigits(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] || ch);
}

function devanagariToRoman(text) {
  if (!text || typeof text !== 'string') return '';
  const withDigits = convertDevanagariDigits(text);
  let out = '';
  const chars = Array.from(withDigits);

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Check nukta combinations (e.g. ज + ़)
    if (next === '़' && DEVANAGARI_CONSONANTS[ch + next]) {
      out += DEVANAGARI_CONSONANTS[ch + next];
      i += 1;
      const afterNukta = chars[i + 1];
      if (afterNukta && DEVANAGARI_MATRAS[afterNukta] === undefined && afterNukta !== '्' && /[\u0900-\u097F]/.test(afterNukta)) {
        out += 'a';
      }
      continue;
    }

    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
    } else if (DEVANAGARI_CONSONANTS[ch]) {
      out += DEVANAGARI_CONSONANTS[ch];
      // Add inherent 'a' if next char is another consonant or end of Devanagari word?
      // Usually omit schwa at word end, include before another consonant unless halant/matra follows
      if (next && DEVANAGARI_MATRAS[next] === undefined && /[\u0900-\u097F]/.test(next) && next !== '्') {
        out += 'a';
      }
    } else if (DEVANAGARI_MATRAS[ch] !== undefined) {
      out += DEVANAGARI_MATRAS[ch];
    } else if (ch === '़') {
      // skip standalone nukta
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Normalizes Hindi/Devanagari/Roman text for phonetic fuzzy matching.
 * e.g. "सुनीता देवी", "Sunitaa Devi", "Suneeta Devi" -> "sunita devi"
 */
function normalizeForSearch(text) {
  if (!text || typeof text !== 'string') return '';
  let roman = devanagariToRoman(text).toLowerCase();
  roman = roman
    .replace(/aa+/g, 'a')
    .replace(/ee+|ii+/g, 'i')
    .replace(/oo+|uu+/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/sh/g, 's')
    .replace(/(.)\1+/g, '$1') // collapse repeated characters like sunitaa -> sunita
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return roman;
}

module.exports = {
  convertDevanagariDigits,
  devanagariToRoman,
  normalizeForSearch
};
