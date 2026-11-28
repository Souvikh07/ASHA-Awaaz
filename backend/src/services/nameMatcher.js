const { normalizeForSearch } = require('../utils/transliterate');

function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function jaroWinklerSimilarity(s1, s2) {
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const len1 = s1.length;
  const len2 = s2.length;
  const matchDistance = Math.floor(Math.max(len1, len2) / 2) - 1;

  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);

  let matches = 0;
  for (let i = 0; i < len1; i += 1) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j += 1) {
      if (s2Matches[j]) continue;
      if (s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches += 1;
      break;
    }
  }

  if (matches === 0) return 0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < len1; i += 1) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k += 1;
    if (s1[i] !== s2[k]) transpositions += 1;
    k += 1;
  }

  const jaro =
    (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  for (let i = 0; i < Math.min(4, len1, len2); i += 1) {
    if (s1[i] === s2[i]) prefix += 1;
    else break;
  }

  return jaro + prefix * 0.1 * (1 - jaro);
}

function computeNameSimilarity(queryName, candidateName) {
  const q = normalizeForSearch(queryName);
  const c = normalizeForSearch(candidateName);
  if (!q || !c) return 0;
  if (q === c) return 1;

  const qTokens = q.split(' ').filter(Boolean);
  const cTokens = c.split(' ').filter(Boolean);

  // Full string Jaro-Winkler + Levenshtein ratio
  const jwFull = jaroWinklerSimilarity(q, c);
  const maxLen = Math.max(q.length, c.length);
  const levFull = 1 - levenshteinDistance(q, c) / maxLen;

  // First-name match boost when query is only first name like "Sunita" -> "Sunita Devi"
  let firstNameScore = 0;
  if (qTokens.length === 1 && cTokens.length >= 1) {
    const qFirst = qTokens[0];
    const cFirst = cTokens[0];
    const jwFirst = jaroWinklerSimilarity(qFirst, cFirst);
    const levFirst = 1 - levenshteinDistance(qFirst, cFirst) / Math.max(qFirst.length, cFirst.length);
    firstNameScore = 0.65 * jwFirst + 0.35 * levFirst;
    if (qFirst === cFirst) firstNameScore = 0.96;
  }

  const fullScore = 0.65 * jwFull + 0.35 * levFull;
  return Math.max(fullScore, firstNameScore);
}

/**
 * Matches an extracted patient name against an ASHA worker's beneficiaries.
 * Strictly avoids auto-picking when multiple beneficiaries match closely (disambiguation).
 */
function matchBeneficiaries(queryName, beneficiaries, hints = {}) {
  if (!queryName || !queryName.trim()) {
    return {
      status: 'missing',
      matches: [],
      selectedBeneficiaryId: null,
      disambiguationRequired: false
    };
  }

  const scored = beneficiaries
    .map((b) => {
      const baseScore = computeNameSimilarity(queryName, b.name);
      let boost = 0;
      if (hints.villageHint && b.village) {
        const vSim = computeNameSimilarity(hints.villageHint, b.village);
        if (vSim >= 0.85) boost += 0.05;
      }
      if (hints.husbandOrFatherHint && b.husbandOrFatherName) {
        const hSim = computeNameSimilarity(hints.husbandOrFatherHint, b.husbandOrFatherName);
        if (hSim >= 0.85) boost += 0.06;
      }
      return {
        beneficiary: b,
        sortScore: baseScore + boost,
        score: Number(Math.min(1, baseScore + boost).toFixed(3))
      };
    })
    .filter((item) => item.score >= 0.72)
    .sort((a, b) => b.sortScore - a.sortScore);

  if (scored.length === 0) {
    return {
      status: 'not_found',
      matches: [],
      selectedBeneficiaryId: null,
      disambiguationRequired: false
    };
  }

  const top = scored[0];
  const nearTop = scored.filter((m) => top.score - m.score <= 0.05 && m.score >= 0.84);

  if (nearTop.length > 1) {
    return {
      status: 'ambiguous',
      matches: nearTop.slice(0, 5).map(formatMatch),
      selectedBeneficiaryId: null,
      disambiguationRequired: true
    };
  }

  if (top.score >= 0.88) {
    return {
      status: 'exact',
      matches: scored.slice(0, 5).map(formatMatch),
      selectedBeneficiaryId: top.beneficiary._id.toString(),
      disambiguationRequired: false
    };
  }

  return {
    status: 'fuzzy',
    matches: scored.slice(0, 5).map(formatMatch),
    selectedBeneficiaryId: null,
    disambiguationRequired: true
  };
}

function formatMatch(item) {
  const b = item.beneficiary;
  return {
    _id: b._id.toString(),
    name: b.name,
    husbandOrFatherName: b.husbandOrFatherName,
    age: b.age,
    village: b.village,
    type: b.type,
    score: item.score
  };
}

module.exports = {
  levenshteinDistance,
  jaroWinklerSimilarity,
  computeNameSimilarity,
  matchBeneficiaries
};
