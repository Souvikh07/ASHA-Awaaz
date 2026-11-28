const Visit = require('../models/Visit');
const Beneficiary = require('../models/Beneficiary');
const { getISTStartOfDayDate, getISTEndOfDayDate, addDaysIST, IST_TIMEZONE } = require('../services/dateResolver');

async function getDashboardStats(req, res, next) {
  try {
    const now = new Date();
    const todayStart = getISTStartOfDayDate(now);
    const todayEnd = getISTEndOfDayDate(now);
    const weekStartYMD = addDaysIST(-6, now);
    const weekStart = new Date(`${weekStartYMD}T00:00:00.000+05:30`);

    const [allWorkerVisits, beneficiaryCount] = await Promise.all([
      Visit.find({ ashaWorker: req.workerId })
        .populate('beneficiary', 'name village type')
        .sort({ date: -1 })
        .lean(),
      Beneficiary.countDocuments({ ashaWorker: req.workerId })
    ]);

    const visitsToday = allWorkerVisits.filter((v) => {
      const d = new Date(v.date);
      return d >= todayStart && d <= todayEnd;
    });

    const visitsWeek = allWorkerVisits.filter((v) => {
      const d = new Date(v.date);
      return d >= weekStart && d <= todayEnd;
    });

    const pendingSync = allWorkerVisits.filter((v) => v.status === 'draft').length;
    const highRiskAlerts = allWorkerVisits.filter((v) => v.riskFlag === 'high').slice(0, 10);

    // 8 minutes saved per visit (2 min voice entry vs 10 min manual typing)
    const MINUTES_SAVED_PER_VISIT = 8;
    const estimatedMinutesSavedToday = visitsToday.length * MINUTES_SAVED_PER_VISIT;
    const estimatedMinutesSavedTotal = allWorkerVisits.length * MINUTES_SAVED_PER_VISIT;

    // Incentive-eligible visits: confirmed/synced ANC (1-4), HBNC, HBYC, PNC visits
    const incentiveEligibleVisits = allWorkerVisits.filter(
      (v) => v.status !== 'draft' && ['ANC', 'HBNC', 'PNC', 'HBYC'].includes(v.type)
    ).length;

    // Build 7-day series in Asia/Kolkata
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const dayLabelFormatter = new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TIMEZONE,
      weekday: 'short'
    });

    const buckets = new Map();
    for (let offset = -6; offset <= 0; offset += 1) {
      const ymd = addDaysIST(offset, now);
      const dt = new Date(`${ymd}T12:00:00.000+05:30`);
      buckets.set(ymd, {
        date: ymd,
        day: dayLabelFormatter.format(dt),
        visits: 0,
        minutesSaved: 0,
        highRisk: 0
      });
    }

    for (const v of visitsWeek) {
      const ymd = formatter.format(new Date(v.date));
      const b = buckets.get(ymd);
      if (b) {
        b.visits += 1;
        b.minutesSaved += MINUTES_SAVED_PER_VISIT;
        if (v.riskFlag === 'high') b.highRisk += 1;
      }
    }

    return res.json({
      success: true,
      stats: {
        visitsToday: visitsToday.length,
        dailyTarget: 10,
        visitsWeek: visitsWeek.length,
        totalVisits: allWorkerVisits.length,
        totalBeneficiaries: beneficiaryCount,
        pendingSync,
        highRiskCount: highRiskAlerts.length,
        highRiskAlerts,
        estimatedMinutesSavedToday,
        estimatedMinutesSavedTotal,
        incentiveEligibleVisits,
        weeklySeries: Array.from(buckets.values())
      }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getDashboardStats };
