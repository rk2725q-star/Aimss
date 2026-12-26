/**
 * ═══════════════════════════════════════════════════════════════════
 *  Dr.AIMSS — AI Performance Analysis Engine  (v1.0)
 *
 *  Exposes: window.DrAIPerformance
 *    - analyzeStudent(userId, opts)  → structured LLM insight (with honest rule-based fallback)
 *    - analyzeCohort(students)       → institution-wide executive summary for Admin Reports
 *    - getCachedAnalysis(userId)     → read cached analysis
 *    - renderAnalysisHTML(result)    → XSS-safe HTML card in 2-color academic theme
 * ═══════════════════════════════════════════════════════════════════
 */
(function () {
  'use strict';

  const CACHE_KEY = 'draimss_ai_perf_cache_v1';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function loadCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (_) { return {}; }
  }
  function saveCache(cache) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (_) {}
  }

  function extractJson(raw) {
    const cleaned = String(raw || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const first = cleaned.indexOf('{');
    const last  = cleaned.lastIndexOf('}');
    if (first === -1 || last <= first) return null;
    try { return JSON.parse(cleaned.slice(first, last + 1)); } catch (_) { return null; }
  }

  function buildRuleBasedStudentAnalysis(user, perf, daily) {
    const weakSubNames = (perf.weakSubjects || []).map(w => `${w.subject} (${w.avgPct}%)`);
    const weakTopNames = (perf.weakTopics || []).slice(0, 4).map(w => `${w.topic} (${w.pct}%)`);
    const strongSubs   = (perf.subjectBreakdown || []).filter(s => s.avgPct >= 70).map(s => `${s.subject} (${s.avgPct}%)`);

    const targetMap = {
      needs_improvement: `Reach Average tier (45%–55%) within 2 weeks by stabilizing core fundamentals.`,
      average:           `Move from Average (${perf.avgPct}%) to Good (65%+) over the next 2–3 weeks.`,
      good:              `Push from Good (${perf.avgPct}%) to Excellent (80%+) with timed daily practice.`,
      excellent:         `Maintain 80%+ consistency and target top rank on the monthly leaderboard.`
    };

    const readiness = Math.max(15, Math.min(98, Math.round(
      (Number(perf.avgPct) || 0) * 0.72 + Math.min(28, (Number(perf.goalMetDays) || 0) * 3)
    )));

    const focusTopic = weakTopNames[0] || weakSubNames[0] || 'your current active slab topic';
    return {
      source: 'rule-based',
      model: 'Local Analytics Engine (AI API offline)',
      generatedAt: new Date().toISOString(),
      fingerprint: `${perf.attemptsCount}|${perf.avgPct}|${perf.learningHours}`,
      readinessScore: readiness,
      tierLabel: perf.tier?.label || 'Needs Improvement',
      diagnosis: perf.attemptsCount > 0
        ? `Based on ${perf.attemptsCount} test attempt(s) (${perf.passedCount} passed) with an average of ${perf.avgPct}% and ${perf.learningHours}h logged this month, performance currently sits in the "${perf.tier?.label}" tier.`
        : `No daily test attempts recorded yet. Complete the first assigned slab material and take the daily test to unlock personalized score diagnostics.`,
      strengths: strongSubs.length
        ? strongSubs
        : (perf.passedCount > 0 ? [`Completed and passed ${perf.passedCount} daily test(s)`] : ['Account ready — complete your first daily test to identify strengths']),
      weakAreas: weakTopNames.length
        ? weakTopNames
        : (weakSubNames.length ? weakSubNames : ['No weak topics flagged yet — maintain regular daily testing']),
      sevenDayPlan: [
        `Day 1: Revise core concepts of ${focusTopic} (45 min) + formula summary notes (15 min).`,
        `Day 2: Solve 10 foundation practice questions from your active slab (60 min).`,
        `Day 3: Use AI Tutor "My Notes" mode to clear 3 doubts on weak topics (45 min) + quick quiz (15 min).`,
        `Day 4: Re-attempt weak topic quiz and review every wrong option (60 min).`,
        `Day 5: Study the next unlocked topic + write 5 key revision points (60 min).`,
        `Day 6: Take a mixed-topic timed practice test (45 min) + error log (15 min).`,
        `Day 7: Weekly revision of all mistakes and check monthly leaderboard target (60 min).`
      ],
      nextTarget: targetMap[perf.tier?.key] || targetMap.average,
      teacherTip: weakSubNames.length
        ? `Schedule a 15-minute targeted revision session covering ${weakSubNames[0]} and verify daily 1h study log compliance.`
        : `Encourage consistent daily 1–3 hour study streaks and advance the student to timed mock tests.`
    };
  }

  function getCachedAnalysis(userId) {
    const cache = loadCache();
    return cache[userId] || null;
  }

  async function analyzeStudent(userId, opts = {}) {
    if (!window.DrPlatform) throw new Error('Platform store not loaded.');
    const state = window.DrPlatform.loadState();
    const user  = state.users?.[userId] || window.DrPlatform.getCurrentUser();
    if (!user) throw new Error('Student record not found.');

    const perf  = window.DrPlatform.getStudentPerformanceReport(userId);
    const daily = window.DrPlatform.getDailyLearningStats(userId);
    const fingerprint = `${perf.attemptsCount}|${perf.avgPct}|${perf.learningHours}`;

    if (!opts.forceRefresh) {
      const cached = getCachedAnalysis(userId);
      if (cached && cached.fingerprint === fingerprint) return cached;
    }

    const fallback = buildRuleBasedStudentAnalysis(user, perf, daily);
    if (typeof callAIWithFallback !== 'function') {
      return fallback;
    }

    const promptData = {
      classLevel: user.classLevel || 'General',
      board: user.board || 'General',
      attemptsCount: perf.attemptsCount,
      passedCount: perf.passedCount,
      avgPct: perf.avgPct,
      tier: perf.tier?.label,
      monthlyLearningHours: perf.learningHours,
      dailyGoalMetDays: perf.goalMetDays,
      todayMinutes: daily?.minutes || 0,
      subjectBreakdown: (perf.subjectBreakdown || []).map(s => ({ subject: s.subject, avgPct: s.avgPct, attempts: s.attempts })),
      weakSubjects: (perf.weakSubjects || []).map(s => `${s.subject} (${s.avgPct}%)`),
      weakTopics: (perf.weakTopics || []).map(t => `${t.topic} (${t.pct}%)`)
    };

    const prompt = `You are an expert academic performance analyst at Dr.AIMSS Educational Academy.
Analyze the student metrics below and return STRICT VALID JSON only (no markdown fences, no extra text).

Student Metrics:
${JSON.stringify(promptData, null, 2)}

Return exact JSON schema:
{
  "readinessScore": 0-100 integer,
  "diagnosis": "2-3 concise honest sentences analyzing performance, consistency, and trend",
  "strengths": ["2 to 3 specific strengths"],
  "weakAreas": ["2 to 4 specific priority weak areas or study gaps"],
  "sevenDayPlan": ["Day 1: ...", "Day 2: ...", "Day 3: ...", "Day 4: ...", "Day 5: ...", "Day 6: ...", "Day 7: ..."],
  "nextTarget": "1 clear measurable target for the next 2 weeks",
  "teacherTip": "1 actionable recommendation for the teacher/mentor"
}`;

    try {
      const res = await callAIWithFallback([
        { role: 'system', content: 'Return ONLY valid JSON matching the requested schema.' },
        { role: 'user', content: prompt }
      ], 1000);

      if (!res || !res.text) return fallback;
      const parsed = extractJson(res.text);
      if (!parsed || !parsed.diagnosis) return fallback;

      const result = {
        source: 'ai',
        model: res.usedModel || res.usedProvider || 'AI Model',
        generatedAt: new Date().toISOString(),
        fingerprint,
        readinessScore: Math.max(0, Math.min(100, Number(parsed.readinessScore) || fallback.readinessScore)),
        tierLabel: perf.tier?.label || fallback.tierLabel,
        diagnosis: String(parsed.diagnosis),
        strengths: Array.isArray(parsed.strengths) && parsed.strengths.length ? parsed.strengths.map(String) : fallback.strengths,
        weakAreas: Array.isArray(parsed.weakAreas) && parsed.weakAreas.length ? parsed.weakAreas.map(String) : fallback.weakAreas,
        sevenDayPlan: Array.isArray(parsed.sevenDayPlan) && parsed.sevenDayPlan.length ? parsed.sevenDayPlan.map(String) : fallback.sevenDayPlan,
        nextTarget: String(parsed.nextTarget || fallback.nextTarget),
        teacherTip: String(parsed.teacherTip || fallback.teacherTip)
      };

      const cache = loadCache();
      cache[userId] = result;
      saveCache(cache);
      return result;
    } catch (_) {
      return fallback;
    }
  }

  async function analyzeCohort(studentsList) {
    const reports = (studentsList || []).map(s => ({
      s,
      perf: window.DrPlatform.getStudentPerformanceReport(s.id)
    }));
    const total = reports.length;
    const avgCohortPct = total ? Math.round(reports.reduce((acc, r) => acc + (r.perf.avgPct || 0), 0) / total) : 0;
    const totalHours   = Math.round(reports.reduce((acc, r) => acc + (r.perf.learningHours || 0), 0) * 10) / 10;
    const tiers = { needs_improvement: 0, average: 0, good: 0, excellent: 0 };
    const weakSubCounts = {};

    reports.forEach(({ perf }) => {
      if (perf.tier?.key && tiers[perf.tier.key] != null) tiers[perf.tier.key]++;
      (perf.weakSubjects || []).forEach(w => {
        weakSubCounts[w.subject] = (weakSubCounts[w.subject] || 0) + 1;
      });
    });

    const topWeak = Object.entries(weakSubCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const fallback = {
      source: 'rule-based',
      model: 'Local Analytics Engine (AI API offline)',
      generatedAt: new Date().toISOString(),
      readinessScore: avgCohortPct,
      tierLabel: 'Cohort Overview',
      diagnosis: `${total} student(s) analyzed. Cohort average score is ${avgCohortPct}% with ${totalHours}h total learning logged this month (${tiers.excellent} Excellent, ${tiers.good} Good, ${tiers.average} Average, ${tiers.needs_improvement} Needs Improvement).`,
      strengths: [
        `${tiers.excellent + tiers.good} student(s) currently scoring Good or Excellent (60%+)`,
        `Total monthly study engagement: ${totalHours} hours across active students`
      ],
      weakAreas: topWeak.length
        ? topWeak.map(([sub, cnt]) => `${sub}: ${cnt} student(s) below target`)
        : ['No recurring institution-wide weak subject flagged yet'],
      sevenDayPlan: [
        `Prioritize remedial classes for ${tiers.needs_improvement} student(s) below 40%.`,
        topWeak[0] ? `Assign an extra practice question paper focusing on ${topWeak[0][0]}.` : 'Publish weekly board-pattern mock papers for every active class.',
        `Review daily 1-hour learning compliance mid-week and recognize top improvers.`
      ],
      nextTarget: `Lift cohort average from ${avgCohortPct}% to ${Math.min(95, avgCohortPct + 8)}% next month.`,
      teacherTip: `Use the AI Question Paper Generator to create targeted Section A/B/C revision tests for the top weak subjects.`
    };

    if (!total || typeof callAIWithFallback !== 'function') return fallback;

    try {
      const prompt = `You are an academic director analyzing institution cohort performance. Return STRICT JSON only.
Cohort Metrics: ${JSON.stringify({ totalStudents: total, avgCohortPct, totalHours, tiers, topWeakSubjects: topWeak })}
Return JSON:
{
  "readinessScore": 0-100,
  "diagnosis": "2 concise executive summary sentences",
  "strengths": ["2 strengths"],
  "weakAreas": ["2-3 priority institutional gaps"],
  "sevenDayPlan": ["3 concrete weekly academic actions"],
  "nextTarget": "1 measurable monthly target",
  "teacherTip": "1 coaching action for faculty"
}`;
      const res = await callAIWithFallback([
        { role: 'system', content: 'Return ONLY valid JSON.' },
        { role: 'user', content: prompt }
      ], 700);
      if (!res?.text) return fallback;
      const parsed = extractJson(res.text);
      if (!parsed?.diagnosis) return fallback;
      return {
        source: 'ai',
        model: res.usedModel || res.usedProvider || 'AI Model',
        generatedAt: new Date().toISOString(),
        readinessScore: Math.max(0, Math.min(100, Number(parsed.readinessScore) || avgCohortPct)),
        tierLabel: 'Cohort Overview',
        diagnosis: String(parsed.diagnosis),
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : fallback.strengths,
        weakAreas: Array.isArray(parsed.weakAreas) ? parsed.weakAreas.map(String) : fallback.weakAreas,
        sevenDayPlan: Array.isArray(parsed.sevenDayPlan) ? parsed.sevenDayPlan.map(String) : fallback.sevenDayPlan,
        nextTarget: String(parsed.nextTarget || fallback.nextTarget),
        teacherTip: String(parsed.teacherTip || fallback.teacherTip)
      };
    } catch (_) {
      return fallback;
    }
  }

  function renderAnalysisHTML(result, opts = {}) {
    if (!result) return '';
    const isAI = result.source === 'ai';
    const badgeColor = isAI ? '#C2185B' : '#1E3A5F';
    const badgeBg = isAI ? 'rgba(194,24,91,0.09)' : 'rgba(30,58,95,0.09)';
    const badgeLabel = isAI ? `✨ AI Analysis (${escHtml(result.model)})` : `📊 ${escHtml(result.model)}`;
    const dt = result.generatedAt ? new Date(result.generatedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

    return `
      <div style="border:1px solid #E4DCE4;border-radius:14px;background:#FAF8FA;padding:16px 18px;margin-top:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <span style="padding:3px 10px;border-radius:999px;font-size:.72rem;font-weight:800;background:${badgeBg};color:${badgeColor};">${badgeLabel}</span>
          <span style="font-size:.74rem;color:#6E615A;">Readiness: <strong style="color:#C2185B;">${Number(result.readinessScore)}/100</strong>${dt ? ' · ' + escHtml(dt) : ''}</span>
        </div>
        <p style="margin:0 0 12px;font-size:.9rem;color:#1D1715;line-height:1.55;">${escHtml(result.diagnosis)}</p>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:12px;">
          <div style="background:#FFFFFF;border:1px solid #E4DCE4;border-radius:10px;padding:10px 12px;">
            <div style="font-size:.72rem;font-weight:800;color:#1E3A5F;text-transform:uppercase;margin-bottom:4px;">✅ Key Strengths</div>
            <ul style="margin:0 0 0 16px;padding:0;font-size:.82rem;color:#3E3530;line-height:1.5;">
              ${(result.strengths || []).map(x => `<li>${escHtml(x)}</li>`).join('')}
            </ul>
          </div>
          <div style="background:#FFFFFF;border:1px solid #E4DCE4;border-radius:10px;padding:10px 12px;">
            <div style="font-size:.72rem;font-weight:800;color:#C2185B;text-transform:uppercase;margin-bottom:4px;">⚠️ Priority Weak Areas</div>
            <ul style="margin:0 0 0 16px;padding:0;font-size:.82rem;color:#3E3530;line-height:1.5;">
              ${(result.weakAreas || []).map(x => `<li>${escHtml(x)}</li>`).join('')}
            </ul>
          </div>
        </div>

        <div style="background:#FFFFFF;border:1px solid #E4DCE4;border-radius:10px;padding:12px 14px;margin-bottom:10px;">
          <div style="font-size:.72rem;font-weight:800;color:#1E3A5F;text-transform:uppercase;margin-bottom:6px;">🗓️ Personalized Action Plan</div>
          <ul style="margin:0 0 0 16px;padding:0;font-size:.82rem;color:#1D1715;line-height:1.55;">
            ${(result.sevenDayPlan || []).map(x => `<li>${escHtml(x)}</li>`).join('')}
          </ul>
        </div>

        <div style="font-size:.82rem;color:#1D1715;padding:8px 12px;border-left:3px solid #C2185B;background:#FFFFFF;border-radius:0 8px 8px 0;">
          <strong>🎯 Next Target:</strong> ${escHtml(result.nextTarget)}
          ${opts.showTeacherTip && result.teacherTip ? `<div style="margin-top:4px;color:#1E3A5F;"><strong>👩‍🏫 Mentor Tip:</strong> ${escHtml(result.teacherTip)}</div>` : ''}
        </div>
      </div>`;
  }

  window.DrAIPerformance = {
    analyzeStudent,
    analyzeCohort,
    getCachedAnalysis,
    renderAnalysisHTML
  };
})();
