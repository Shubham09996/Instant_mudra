/**
 * Resolves real bureau credit scores (CIBIL / CRIF / Experian / CAM) from DB rows
 * without ever falling back to a hardcoded static score like 720.
 */

const CRIF_NOT_SCORED_LABELS = {
  '-1': 'New to Credit (NTC)',
  '1': 'New to Credit (NTC)',
  '10': 'Not Scored (Deceased)',
  '11': 'Not Scored (>50 Active A/Cs)',
  '12': 'Not Scored (Bureau Code 12)',
  '13': 'Not Scored (Bureau Code 13)',
  '14': 'Not Scored (Bureau Code 14)',
  '15': 'Not Scored (Insufficient History)',
  '17': 'Not Scored (Insufficient Info)',
};

const parseScoreCandidate = (val) => {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  if (!trimmed || trimmed === '0' || trimmed === '—' || trimmed === '-' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'not generated') {
    return null;
  }
  if (/^ntc/i.test(trimmed)) return -1;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num === 0) return null;
  return num;
};

/**
 * Given a DB row containing optional bureau score columns from leads, credit_report_details,
 * and cam_details, returns normalized real-time bureau metadata:
 * {
 *   cibilScore: number | string | null,   // 300-900 integer, 'NTC (-1)', raw CRIF not-scored code (<300), or null
 *   cibilGrade: string,                   // e.g. 'Excellent', 'Good', 'Fair', 'High Risk', 'New to Credit', 'Not Scored (...)', 'Not Generated'
 *   bureauSource: string | null,          // 'CIBIL' | 'CRIF' | 'EXPERIAN' | 'CAM' | null
 *   experianScore: number | null,
 *   crifScore: number | null
 * }
 */
export function resolveBureauScore(row = {}) {
  const candidates = [
    { val: row.crd_cibil_score ?? row.bureau_cibil_score ?? row.crd_cibil, source: 'CIBIL' },
    { val: row.crd_score, source: row.crd_bureau ? String(row.crd_bureau).toUpperCase() : 'BUREAU' },
    { val: row.l_cibil_score ?? row.cibil_score, source: 'CIBIL' },
    { val: row.crd_crif_score ?? row.crd_crif, source: 'CRIF' },
    { val: row.l_crif_score ?? row.crif_score, source: 'CRIF' },
    { val: row.crd_experian_score ?? row.experian_score, source: 'EXPERIAN' },
    { val: row.l_experian_score, source: 'EXPERIAN' },
    { val: row.cam_cibil_score ?? row.cam_cibil, source: 'CAM' },
  ];

  const crifNum = parseScoreCandidate(row.crd_crif_score ?? row.crd_crif ?? row.l_crif_score ?? row.crif_score);
  const experianNum = parseScoreCandidate(row.crd_experian_score ?? row.experian_score ?? row.l_experian_score);

  let chosenValid = null;
  let chosenLow = null;

  for (const c of candidates) {
    const num = parseScoreCandidate(c.val);
    if (num === null) continue;
    if (num >= 300 && num <= 900) {
      chosenValid = { num, source: c.source };
      break;
    }
    if (!chosenLow && (num === -1 || (num > 0 && num < 300))) {
      chosenLow = { num, source: c.source };
    }
  }

  if (chosenValid) {
    const score = chosenValid.num;
    const grade =
      row.ai_score_interpretation ||
      row.cibil_grade ||
      (score >= 750 ? 'Excellent' : score >= 700 ? 'Good' : score >= 650 ? 'Fair' : score >= 600 ? 'Average' : 'High Risk');

    return {
      cibilScore: score,
      cibilGrade: grade,
      bureauSource: chosenValid.source,
      experianScore: experianNum,
      crifScore: crifNum,
    };
  }

  if (chosenLow) {
    const code = chosenLow.num;
    if (code === -1) {
      return {
        cibilScore: 'NTC (-1)',
        cibilGrade: 'New to Credit',
        bureauSource: chosenLow.source,
        experianScore: experianNum,
        crifScore: crifNum,
      };
    }
    return {
      cibilScore: code,
      cibilGrade: CRIF_NOT_SCORED_LABELS[String(code)] || (code === 1 ? 'New to Credit' : `Not Scored (Code ${code})`),
      bureauSource: chosenLow.source,
      experianScore: experianNum,
      crifScore: crifNum,
    };
  }

  return {
    cibilScore: null,
    cibilGrade: 'Not Generated',
    bureauSource: null,
    experianScore: experianNum,
    crifScore: crifNum,
  };
}

/**
 * Reusable SQL expression for real-time bureau score across leads, credit_report_details, and cam_details
 * (Returns NULL when no score exists — never a static 720).
 */
export const SQL_REAL_BUREAU_SCORE = `
  COALESCE(
    NULLIF(crd.cibil_score, 0),
    NULLIF(crd.score, 0),
    NULLIF(l.cibil_score, 0),
    NULLIF(crd.crif_score, 0),
    NULLIF(l.crif_score, 0),
    NULLIF(crd.experian_score, 0),
    NULLIF(l.experian_score, 0),
    NULLIF(CAST(NULLIF(TRIM(cam.cibil_score), '') AS SIGNED), 0)
  )
`.trim();
