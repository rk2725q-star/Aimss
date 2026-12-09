/**
 * ═══════════════════════════════════════════════════════════════════
 *  Dr.AIMSS — Unified Platform State & Business Logic Engine v1.0
 *  Covers UI-First Persistence (localStorage) with Supabase-ready shapes:
 *   1. Admissions, Unique ID Generation & Digital ID Cards
 *   2. Course Catalog, Monthly/Yearly Pricing & Expiry Management
 *   3. Role & Department/Staff Access Rules
 *   4. Curriculum Slabs, Daily Learning Time Tracker & Topic Unlocks
 *   5. Daily Tests, Retake Rules & 4-Tier Performance Classification
 *   6. Monthly Leaderboard, Awards & Winner Archive
 *   7. Payment Ledger (Razorpay UI-first mock → live API swap-ready)
 * ═══════════════════════════════════════════════════════════════════
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'draimss_platform_v1';

  const PERFORMANCE_TIERS = [
    { key: 'needs_improvement', min: 0,  max: 39,  label: 'Needs Improvement', color: '#f87171', bg: 'rgba(248,113,113,0.14)', border: 'rgba(248,113,113,0.35)', icon: '⚠️' },
    { key: 'average',           min: 40, max: 59,  label: 'Average',           color: '#fbbf24', bg: 'rgba(251,191,36,0.14)',  border: 'rgba(251,191,36,0.35)',  icon: '📈' },
    { key: 'good',              min: 60, max: 79,  label: 'Good',              color: '#38bdf8', bg: 'rgba(56,189,248,0.14)',  border: 'rgba(56,189,248,0.35)',  icon: '👍' },
    { key: 'excellent',         min: 80, max: 100, label: 'Excellent',         color: '#4ade80', bg: 'rgba(74,222,128,0.14)',  border: 'rgba(74,222,128,0.35)',  icon: '🏆' }
  ];

  const DEFAULT_COURSES = [
    {
      id: 'course-6-8',
      code: '6-8',
      title: 'Class 6th – 8th Foundation',
      subtitle: 'CBSE & Stateboard Core + Maths, Science & Coding',
      department: 'Foundation (6th–8th)',
      eligibleClasses: ['6', '7', '8'],
      monthlyFee: 299,
      yearlyFee: 2500,
      yearlyOriginalFee: 2999,
      yearlyDiscount: 499,
      active: true,
      badge: 'Popular Foundation'
    },
    {
      id: 'course-9-10',
      code: '9-10',
      title: 'Class 9th – 10th Board Excellence',
      subtitle: 'CBSE & Stateboard Board Prep + Daily Slabs & Mock Tests',
      department: 'Secondary (9th–10th)',
      eligibleClasses: ['9', '10'],
      monthlyFee: 399,
      yearlyFee: 3500,
      yearlyOriginalFee: 4000,
      yearlyDiscount: 500,
      active: true,
      badge: 'Best Value'
    },
    {
      id: 'course-11-12',
      code: '11-12',
      title: 'Class 11th – 12th Senior Science',
      subtitle: 'Physics, Chemistry, Biology & Maths Mastery',
      department: 'Higher Secondary (11th–12th)',
      eligibleClasses: ['11', '12'],
      monthlyFee: 499,
      yearlyFee: 4500,
      yearlyOriginalFee: 5200,
      yearlyDiscount: 700,
      active: true,
      badge: 'Board + Lab'
    },
    {
      id: 'course-neet-jee',
      code: 'neet-jee',
      title: 'NEET / JEE Integrated Prep',
      subtitle: 'High-Yield NCERT Slabs, Daily Rankers Tests & AI Doubt Tutor',
      department: 'Competitive Exams',
      eligibleClasses: ['11', '12', 'neet', 'jee'],
      monthlyFee: 599,
      yearlyFee: 5500,
      yearlyOriginalFee: 6500,
      yearlyDiscount: 1000,
      active: true,
      badge: 'Target Rankers'
    }
  ];

  function createDefaultSlabs() {
    const mkQuestions = (subject, topic) => [
      { q: `Which foundational principle is central to ${topic} in ${subject}?`, a: ['Core Concept & Formula Application', 'Unverified Assumption', 'Random Estimation', 'None of these'], c: 0 },
      { q: `When solving ${topic} problems, what is the recommended first step?`, a: ['Skip given values', 'Identify given quantities and applicable rule', 'Guess final units', 'Ignore constraints'], c: 1 },
      { q: `Consistent daily practice of ${topic} helps improve:`, a: ['Conceptual accuracy & exam speed', 'Guesswork only', 'Memorization without logic', 'None'], c: 0 },
      { q: `In ${subject} assessments, ${topic} mastery is verified when you:`, a: ['Achieve passing score after completing study material', 'Skip the daily test', 'Ignore weak areas', 'Copy notes without reading'], c: 0 },
      { q: `Which metric determines unlocking the next slab after ${topic}?`, a: ['Login count only', 'Passing the Daily Topic Test', 'Changing theme mode', 'Closing browser'], c: 1 }
    ];

    return {
      'course-6-8': [
        { id: 'slab-68-1', orderIndex: 1, subject: 'Mathematics', slabLabel: 'Slab 1', title: 'Number Systems & Fractions', minStudyMinutes: 30, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'dW8Cy6WrO94', summary: 'Place value, LCM/HCF, equivalent fractions, and decimal conversions with worked examples.', questions: mkQuestions('Mathematics', 'Number Systems & Fractions') },
        { id: 'slab-68-2', orderIndex: 2, subject: 'Mathematics', slabLabel: 'Slab 2', title: 'Algebraic Expressions & Equations', minStudyMinutes: 30, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'k7Uc84U04Ik', summary: 'Variables, constants, linear equations in one variable, and word problem translation.', questions: mkQuestions('Mathematics', 'Algebraic Expressions') },
        { id: 'slab-68-3', orderIndex: 3, subject: 'Science', slabLabel: 'Slab 3', title: 'Light, Force & Energy Basics', minStudyMinutes: 30, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'rz5TGN7eUcM', summary: 'Reflection, shadows, balanced vs unbalanced forces, and energy conservation.', questions: mkQuestions('Science', 'Light, Force & Energy') },
        { id: 'slab-68-4', orderIndex: 4, subject: 'Mathematics', slabLabel: 'Final Assessment', title: 'Foundation Cumulative Assessment', minStudyMinutes: 45, passingPct: 50, maxRetakes: 2, isFinal: true, videoId: 'ZM8ECpBuQYE', summary: 'Comprehensive assessment covering Slabs 1–3 across Maths and Science.', questions: mkQuestions('Foundation', 'Cumulative Assessment') }
      ],
      'course-9-10': [
        { id: 'slab-910-1', orderIndex: 1, subject: 'Mathematics', slabLabel: 'Slab 1', title: 'Quadratic Equations & Polynomials', minStudyMinutes: 45, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'wkoCmqd9zvY', summary: 'Roots, discriminant analysis, factorization, and graphical interpretation.', questions: mkQuestions('Mathematics', 'Quadratic Equations') },
        { id: 'slab-910-2', orderIndex: 2, subject: 'Mathematics', slabLabel: 'Slab 2', title: 'Trigonometry & Heights/Distances', minStudyMinutes: 45, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'wkoCmqd9zvY', summary: 'Trigonometric ratios, identities, standard angles, and elevation applications.', questions: mkQuestions('Mathematics', 'Trigonometry') },
        { id: 'slab-910-3', orderIndex: 3, subject: 'Physics', slabLabel: 'Slab 3', title: 'Electricity & Magnetic Effects', minStudyMinutes: 45, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'VqyzmZ9xS3g', summary: "Ohm's Law, series/parallel circuits, power, and electromagnetic induction.", questions: mkQuestions('Physics', 'Electricity & Magnetism') },
        { id: 'slab-910-4', orderIndex: 4, subject: 'Biology', slabLabel: 'Final Assessment', title: 'Board Mastery Final Assessment', minStudyMinutes: 60, passingPct: 50, maxRetakes: 2, isFinal: true, videoId: 'X9NFkpWqsGU', summary: 'Full-syllabus check across Maths, Physics, and Life Processes.', questions: mkQuestions('Board Exam', 'Board Mastery Assessment') }
      ],
      'course-11-12': [
        { id: 'slab-1112-1', orderIndex: 1, subject: 'Physics', slabLabel: 'Slab 1', title: 'Laws of Motion & Electrostatics', minStudyMinutes: 60, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'bKjwF9nTlHU', summary: 'Free-body diagrams, friction, Coulomb law, and electric flux.', questions: mkQuestions('Physics', 'Laws of Motion & Electrostatics') },
        { id: 'slab-1112-2', orderIndex: 2, subject: 'Chemistry', slabLabel: 'Slab 2', title: 'Chemical Bonding & Electrochemistry', minStudyMinutes: 60, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'WvoP5fJzShw', summary: 'Hybridization, VSEPR theory, Nernst equation, and conductance.', questions: mkQuestions('Chemistry', 'Chemical Bonding') },
        { id: 'slab-1112-3', orderIndex: 3, subject: 'Biology', slabLabel: 'Slab 3', title: 'Cell Cycle & Genetics', minStudyMinutes: 60, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: '3zIfqFP9E60', summary: 'Mitosis, meiosis, Mendelian inheritance, and molecular basis.', questions: mkQuestions('Biology', 'Genetics & Cell Cycle') },
        { id: 'slab-1112-4', orderIndex: 4, subject: 'Physics', slabLabel: 'Final Assessment', title: 'Senior Science Final Assessment', minStudyMinutes: 60, passingPct: 50, maxRetakes: 2, isFinal: true, videoId: 'X4GsBJeN2Is', summary: 'Integrated senior secondary mock test across PCM/PCB slabs.', questions: mkQuestions('Senior Science', 'Final Assessment') }
      ],
      'course-neet-jee': [
        { id: 'slab-nj-1', orderIndex: 1, subject: 'Physics', slabLabel: 'Slab 1', title: 'Mechanics & Ray Optics Ranker', minStudyMinutes: 60, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'CuTEwYhQPBs', summary: 'Rotational dynamics, work-energy theorem, lens maker formula.', questions: mkQuestions('Physics', 'Mechanics & Ray Optics') },
        { id: 'slab-nj-2', orderIndex: 2, subject: 'Chemistry', slabLabel: 'Slab 2', title: 'Organic Mechanisms & Thermodynamics', minStudyMinutes: 60, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'HKHgzLBoJas', summary: 'SN1/SN2, aromaticity, enthalpy, entropy, and Gibbs free energy.', questions: mkQuestions('Chemistry', 'Organic Mechanisms') },
        { id: 'slab-nj-3', orderIndex: 3, subject: 'Biology', slabLabel: 'Slab 3', title: 'Human Physiology & Ecology', minStudyMinutes: 60, passingPct: 40, maxRetakes: 3, isFinal: false, videoId: 'Ghj48M_T_rQ', summary: 'Cardiac cycle, neural control, population interactions, NCERT line-by-line.', questions: mkQuestions('Biology', 'Human Physiology') },
        { id: 'slab-nj-4', orderIndex: 4, subject: 'Biology', slabLabel: 'Final Assessment', title: 'All-India Ranker Final Test', minStudyMinutes: 60, passingPct: 50, maxRetakes: 2, isFinal: true, videoId: 'CtRJIXXkh2E', summary: 'Timed ranker assessment unlocking full completion badge.', questions: mkQuestions('NEET/JEE', 'Ranker Final Test') }
      ]
    };
  }

  function createDefaultState() {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    return {
      version: 1,
      settings: {
        admissionFeeInr: 99,
        requireAdmissionForTeachers: true,
        requireAdmissionForStaff: true,
        defaultPassingPct: 40,
        defaultMaxRetakes: 3,
        dailyMinMinutes: 60,
        dailyTargetMinutes: 180,
        studyDaysMode: 'all_days' // 'all_days' | 'working_days'
      },
      users: {
        'demo-student-1': {
          id: 'demo-student-1',
          fullName: 'Aarav Krishnan',
          email: 'aarav.k@aimss.edu',
          phone: '+91 98765 43210',
          role: 'student',
          classLevel: '10',
          board: 'cbse',
          department: 'Secondary (9th–10th)',
          institutionId: 'DRAIMSS01',
          institutionName: 'Dr.AIMSS Educational Academy',
          photoUrl: '',
          admissionId: 'AIMSS-DRAIMSS01-2026-0101',
          admissionPaid: true,
          admissionPaidAt: new Date(Date.now() - 18 * 86400000).toISOString(),
          active: true
        },
        'demo-student-2': {
          id: 'demo-student-2',
          fullName: 'Priya Dharshini',
          email: 'priya.d@aimss.edu',
          phone: '+91 98765 43211',
          role: 'student',
          classLevel: '8',
          board: 'stateboard',
          department: 'Foundation (6th–8th)',
          institutionId: 'DRAIMSS01',
          institutionName: 'Dr.AIMSS Educational Academy',
          photoUrl: '',
          admissionId: 'AIMSS-DRAIMSS01-2026-0102',
          admissionPaid: true,
          admissionPaidAt: new Date(Date.now() - 15 * 86400000).toISOString(),
          active: true
        },
        'demo-teacher-1': {
          id: 'demo-teacher-1',
          fullName: 'Dr. Kavitha Raman',
          email: 'kavitha.r@aimss.edu',
          phone: '+91 98765 43212',
          role: 'teacher',
          classLevel: '',
          board: '',
          department: 'Secondary (9th–10th)',
          assignedClasses: ['9', '10'],
          institutionId: 'DRAIMSS01',
          institutionName: 'Dr.AIMSS Educational Academy',
          photoUrl: '',
          admissionId: 'AIMSS-DRAIMSS01-2026-T011',
          admissionPaid: true,
          admissionPaidAt: new Date(Date.now() - 30 * 86400000).toISOString(),
          active: true
        },
        'demo-staff-1': {
          id: 'demo-staff-1',
          fullName: 'Suresh Babu',
          email: 'suresh.office@aimss.edu',
          phone: '+91 98765 43213',
          role: 'staff',
          classLevel: '',
          board: '',
          department: 'Admissions & Desk',
          staffPermissions: ['view_admissions', 'manage_id_cards', 'view_payments'],
          institutionId: 'DRAIMSS01',
          institutionName: 'Dr.AIMSS Educational Academy',
          photoUrl: '',
          admissionId: 'AIMSS-DRAIMSS01-2026-S004',
          admissionPaid: true,
          admissionPaidAt: new Date(Date.now() - 25 * 86400000).toISOString(),
          active: true
        }
      },
      activeDemoUserId: null,
      courses: DEFAULT_COURSES,
      slabsByCourse: createDefaultSlabs(),
      enrollments: {
        'demo-student-1': {
          courseId: 'course-9-10',
          planType: 'yearly',
          amountPaid: 3500,
          startsAt: new Date(Date.now() - 18 * 86400000).toISOString(),
          expiresAt: new Date(Date.now() + 347 * 86400000).toISOString(),
          status: 'active'
        },
        'demo-student-2': {
          courseId: 'course-6-8',
          planType: 'monthly',
          amountPaid: 299,
          startsAt: new Date(Date.now() - 15 * 86400000).toISOString(),
          expiresAt: new Date(Date.now() + 15 * 86400000).toISOString(),
          status: 'active'
        }
      },
      payments: [
        {
          id: 'pay-seed-1',
          userId: 'demo-student-1',
          userName: 'Aarav Krishnan',
          email: 'aarav.k@aimss.edu',
          type: 'admission',
          label: 'One-Time Admission & ID Card Fee',
          amountInr: 99,
          method: 'UPI',
          gateway: 'razorpay_ui',
          orderId: 'order_rzp_seed101',
          paymentId: 'pay_rzp_seed101',
          status: 'paid',
          paidAt: new Date(Date.now() - 18 * 86400000).toISOString()
        },
        {
          id: 'pay-seed-2',
          userId: 'demo-student-1',
          userName: 'Aarav Krishnan',
          email: 'aarav.k@aimss.edu',
          type: 'course',
          courseId: 'course-9-10',
          planType: 'yearly',
          label: 'Class 9th – 10th Board Excellence (Yearly)',
          amountInr: 3500,
          method: 'Card',
          gateway: 'razorpay_ui',
          orderId: 'order_rzp_seed102',
          paymentId: 'pay_rzp_seed102',
          status: 'paid',
          paidAt: new Date(Date.now() - 18 * 86400000).toISOString()
        }
      ],
      topicProgress: {
        'demo-student-1': {
          'slab-910-1': { materialCompleted: true, passed: true, bestPct: 86, attempts: 1, lastAttemptAt: new Date(Date.now() - 2 * 86400000).toISOString() },
          'slab-910-2': { materialCompleted: false, passed: false, bestPct: 0, attempts: 0 }
        },
        'demo-student-2': {
          'slab-68-1': { materialCompleted: true, passed: true, bestPct: 92, attempts: 1, lastAttemptAt: new Date(Date.now() - 1 * 86400000).toISOString() }
        }
      },
      testAttempts: [
        { id: 'att-seed-1', userId: 'demo-student-1', userName: 'Aarav Krishnan', courseId: 'course-9-10', slabId: 'slab-910-1', subject: 'Mathematics', topic: 'Quadratic Equations & Polynomials', score: 4, total: 5, pct: 80, passed: true, attemptNo: 1, yearMonth: ym, ts: new Date(Date.now() - 2 * 86400000).toISOString() },
        { id: 'att-seed-2', userId: 'demo-student-2', userName: 'Priya Dharshini', courseId: 'course-6-8', slabId: 'slab-68-1', subject: 'Mathematics', topic: 'Number Systems & Fractions', score: 5, total: 5, pct: 100, passed: true, attemptNo: 1, yearMonth: ym, ts: new Date(Date.now() - 1 * 86400000).toISOString() }
      ],
      learningLogs: {
        'demo-student-1': {
          [todayKey()]: { seconds: 2400, yearMonth: ym },
          [offsetDateKey(-1)]: { seconds: 4500, yearMonth: ym },
          [offsetDateKey(-2)]: { seconds: 5400, yearMonth: ym }
        },
        'demo-student-2': {
          [todayKey()]: { seconds: 4200, yearMonth: ym },
          [offsetDateKey(-1)]: { seconds: 3900, yearMonth: ym }
        }
      },
      monthlyAwards: [
        {
          id: 'awd-seed-1',
          yearMonth: prevYm,
          rank: 1,
          userId: 'demo-student-1',
          studentName: 'Aarav Krishnan',
          admissionId: 'AIMSS-DRAIMSS01-2026-0101',
          courseTitle: 'Class 9th – 10th Board Excellence',
          avgPct: 94,
          learningHours: 48.5,
          consistencyDays: 24,
          compositeScore: 93,
          prizeTitle: 'Gold Academic Merit Award',
          prizeAmount: 2000,
          announcedAt: new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
        },
        {
          id: 'awd-seed-2',
          yearMonth: prevYm,
          rank: 2,
          userId: 'demo-student-2',
          studentName: 'Priya Dharshini',
          admissionId: 'AIMSS-DRAIMSS01-2026-0102',
          courseTitle: 'Class 6th – 8th Foundation',
          avgPct: 89,
          learningHours: 41.0,
          consistencyDays: 22,
          compositeScore: 88,
          prizeTitle: 'Silver Consistency Award',
          prizeAmount: 1000,
          announcedAt: new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
        }
      ],
      sequenceCounter: 103
    };
  }

  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function offsetDateKey(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function currentYearMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = createDefaultState();
        saveState(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.courses) {
        const init = createDefaultState();
        saveState(init);
        return init;
      }
      return parsed;
    } catch (_) {
      const init = createDefaultState();
      saveState(init);
      return init;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new CustomEvent('draimss-platform-updated', { detail: { ts: Date.now() } }));
    } catch (err) {
      console.warn('[DrPlatform] Failed to persist state:', err);
    }
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ── Current User Resolution (Auth-linked OR Local UI Profile) ── */
  function getCurrentUser() {
    const state = loadState();
    const authUser = window.DrAuth?.getUser?.();
    if (authUser && authUser.id) {
      if (!state.users[authUser.id]) {
        const role = window.DrAuth?.getRole?.() || authUser.user_metadata?.role || 'student';
        const instId = window.DrAuth?.getInstitutionId?.() || authUser.user_metadata?.institution_id || 'DRAIMSS01';
        const board = window.DrAuth?.getBoard?.() || localStorage.getItem('student-board') || 'cbse';
        const cls = window.DrAuth?.getClassName?.() || localStorage.getItem('student-class') || '10';
        state.users[authUser.id] = {
          id: authUser.id,
          fullName: authUser.user_metadata?.full_name || (authUser.email || '').split('@')[0] || 'Member',
          email: authUser.email || '',
          phone: authUser.user_metadata?.phone || '',
          role,
          classLevel: cls,
          board,
          department: role === 'teacher' ? 'Science & Maths' : '',
          assignedClasses: role === 'teacher' ? ['9', '10'] : [],
          institutionId: instId,
          institutionName: authUser.user_metadata?.institution_name || 'Dr.AIMSS Educational Academy',
          photoUrl: '',
          admissionId: null,
          admissionPaid: false,
          admissionPaidAt: null,
          active: true
        };
        saveState(state);
      }
      return state.users[authUser.id];
    }

    const activeId = state.activeDemoUserId || localStorage.getItem('draimss_guest_uid') || 'guest-user';
    if (!state.users[activeId]) {
      state.users[activeId] = {
        id: activeId,
        fullName: localStorage.getItem('draimss_guest_name') || '',
        email: localStorage.getItem('draimss_guest_email') || '',
        phone: '',
        role: localStorage.getItem('draimss_guest_role') || 'student',
        classLevel: localStorage.getItem('student-class') || '10',
        board: localStorage.getItem('student-board') || 'cbse',
        department: '',
        assignedClasses: [],
        institutionId: localStorage.getItem('draimss_institution_id') || 'DRAIMSS01',
        institutionName: 'Dr.AIMSS Educational Academy',
        photoUrl: '',
        admissionId: null,
        admissionPaid: false,
        admissionPaidAt: null,
        active: true
      };
      saveState(state);
    }
    return state.users[activeId];
  }

  function updateUserProfile(userId, patch) {
    const state = loadState();
    const existing = state.users[userId] || getCurrentUser();
    const updated = { ...existing, ...patch, id: existing.id };
    state.users[updated.id] = updated;
    if (updated.classLevel) {
      try { localStorage.setItem('student-class', updated.classLevel); } catch (_) {}
    }
    if (updated.board) {
      try { localStorage.setItem('student-board', updated.board); } catch (_) {}
    }
    saveState(state);
    return updated;
  }

  function generateAdmissionId(user) {
    const state = loadState();
    state.sequenceCounter = (state.sequenceCounter || 100) + 1;
    const seq = String(state.sequenceCounter).padStart(4, '0');
    const inst = String(user.institutionId || 'AIMSS').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'AIMSS';
    const year = new Date().getFullYear();
    const prefix = user.role === 'teacher' ? 'T' : user.role === 'staff' ? 'S' : user.role === 'admin' ? 'A' : '';
    saveState(state);
    return `AIMSS-${inst}-${year}-${prefix}${seq}`;
  }

  function completeAdmissionPayment(userId, profilePatch, paymentResult) {
    const state = loadState();
    const cur = state.users[userId] || getCurrentUser();
    const merged = { ...cur, ...profilePatch, id: cur.id };
    if (!merged.admissionId) {
      state.sequenceCounter = (state.sequenceCounter || 100) + 1;
      const seq = String(state.sequenceCounter).padStart(4, '0');
      const inst = String(merged.institutionId || 'AIMSS').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'AIMSS';
      const prefix = merged.role === 'teacher' ? 'T' : merged.role === 'staff' ? 'S' : merged.role === 'admin' ? 'A' : '';
      merged.admissionId = `AIMSS-${inst}-${new Date().getFullYear()}-${prefix}${seq}`;
    }
    merged.admissionPaid = true;
    merged.admissionPaidAt = paymentResult?.paidAt || new Date().toISOString();
    state.users[merged.id] = merged;

    // Prevent duplicate admission payment entry for same user
    const alreadyPaid = state.payments.some(p => p.userId === merged.id && p.type === 'admission' && p.status === 'paid');
    if (!alreadyPaid) {
      state.payments.unshift({
        id: 'pay_' + Date.now().toString(36),
        userId: merged.id,
        userName: merged.fullName || merged.email || 'Member',
        email: merged.email || '',
        type: 'admission',
        label: 'One-Time Admission & Digital ID Card Fee',
        amountInr: state.settings.admissionFeeInr || 99,
        method: paymentResult?.method || 'UPI',
        gateway: paymentResult?.isMock ? 'razorpay_ui' : 'razorpay',
        orderId: paymentResult?.razorpay_order_id || ('order_mock_' + Date.now()),
        paymentId: paymentResult?.razorpay_payment_id || ('pay_mock_' + Date.now()),
        status: 'paid',
        paidAt: merged.admissionPaidAt
      });
    }

    saveState(state);
    return merged;
  }

  function requiresAdmissionPayment(user) {
    const state = loadState();
    if (!user) return true;
    if (user.role === 'admin') return false;
    if (user.role === 'teacher') return state.settings.requireAdmissionForTeachers !== false;
    if (user.role === 'staff') return state.settings.requireAdmissionForStaff !== false;
    return true;
  }

  /* ── Courses & Pricing ── */
  function getCourses(includeDisabled = false) {
    const state = loadState();
    return includeDisabled ? state.courses : state.courses.filter(c => c.active !== false);
  }

  function getEligibleCourses(user) {
    const courses = getCourses(false);
    if (!user || user.role !== 'student' || !user.classLevel) return courses;
    const cls = String(user.classLevel).toLowerCase();
    const matched = courses.filter(c => !c.eligibleClasses?.length || c.eligibleClasses.map(x => String(x).toLowerCase()).includes(cls));
    return matched.length ? matched : courses;
  }

  function upsertCourse(courseObj) {
    const state = loadState();
    const idx = state.courses.findIndex(c => c.id === courseObj.id);
    if (idx >= 0) {
      state.courses[idx] = { ...state.courses[idx], ...courseObj };
    } else {
      const id = courseObj.id || ('course-' + Date.now().toString(36));
      state.courses.push({ ...courseObj, id });
      if (!state.slabsByCourse[id]) state.slabsByCourse[id] = [];
    }
    saveState(state);
    return state.courses;
  }

  function toggleCourseActive(courseId) {
    const state = loadState();
    const c = state.courses.find(x => x.id === courseId);
    if (c) c.active = !c.active;
    saveState(state);
    return c;
  }

  /* ── Subscriptions & Expiry ── */
  function getEnrollment(userId) {
    const state = loadState();
    const enr = state.enrollments[userId] || null;
    if (!enr) return null;
    const expired = enr.expiresAt && new Date(enr.expiresAt).getTime() <= Date.now();
    if (expired && enr.status !== 'expired') {
      enr.status = 'expired';
      state.enrollments[userId] = enr;
      saveState(state);
    }
    const daysLeft = enr.expiresAt
      ? Math.max(0, Math.ceil((new Date(enr.expiresAt).getTime() - Date.now()) / 86400000))
      : 0;
    return { ...enr, isExpired: Boolean(expired || enr.status === 'expired'), daysLeft };
  }

  function activateCourseSubscription(userId, courseId, planType, paymentResult) {
    const state = loadState();
    const user = state.users[userId] || getCurrentUser();
    const course = state.courses.find(c => c.id === courseId);
    if (!course) throw new Error('Course not found');

    const now = new Date();
    const days = planType === 'yearly' ? 365 : 30;
    const expiresAt = new Date(now.getTime() + days * 86400000).toISOString();
    const amount = planType === 'yearly' ? Number(course.yearlyFee) : Number(course.monthlyFee);

    const enrollment = {
      courseId: course.id,
      courseTitle: course.title,
      planType,
      amountPaid: amount,
      startsAt: now.toISOString(),
      expiresAt,
      status: 'active'
    };

    state.enrollments[user.id] = enrollment;
    state.payments.unshift({
      id: 'pay_' + Date.now().toString(36),
      userId: user.id,
      userName: user.fullName || user.email || 'Student',
      email: user.email || '',
      type: 'course',
      courseId: course.id,
      planType,
      label: `${course.title} (${planType === 'yearly' ? 'Yearly' : 'Monthly'})`,
      amountInr: amount,
      method: paymentResult?.method || 'UPI',
      gateway: paymentResult?.isMock ? 'razorpay_ui' : 'razorpay',
      orderId: paymentResult?.razorpay_order_id || ('order_mock_' + Date.now()),
      paymentId: paymentResult?.razorpay_payment_id || ('pay_mock_' + Date.now()),
      status: 'paid',
      paidAt: now.toISOString()
    });

    saveState(state);
    return enrollment;
  }

  function setEnrollmentExpiry(userId, daysOffset) {
    const state = loadState();
    const enr = state.enrollments[userId];
    if (!enr) return null;
    const target = new Date(Date.now() + daysOffset * 86400000).toISOString();
    enr.expiresAt = target;
    enr.status = daysOffset > 0 ? 'active' : 'expired';
    saveState(state);
    return enr;
  }

  /* ── Curriculum Slabs & Unlock Progression ── */
  function getSlabsForCourse(courseId) {
    const state = loadState();
    const list = state.slabsByCourse[courseId] || [];
    return [...list].sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
  }

  function saveSlab(courseId, slabObj) {
    const state = loadState();
    if (!state.slabsByCourse[courseId]) state.slabsByCourse[courseId] = [];
    const list = state.slabsByCourse[courseId];
    const idx = list.findIndex(s => s.id === slabObj.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...slabObj };
    } else {
      list.push({
        ...slabObj,
        id: slabObj.id || ('slab-' + Date.now().toString(36)),
        orderIndex: slabObj.orderIndex || (list.length + 1)
      });
    }
    saveState(state);
    return getSlabsForCourse(courseId);
  }

  function deleteSlab(courseId, slabId) {
    const state = loadState();
    if (!state.slabsByCourse[courseId]) return;
    state.slabsByCourse[courseId] = state.slabsByCourse[courseId].filter(s => s.id !== slabId);
    saveState(state);
  }

  function getSlabsWithStatus(userId, courseId) {
    const state = loadState();
    const slabs = getSlabsForCourse(courseId);
    const progMap = state.topicProgress[userId] || {};
    const enr = getEnrollment(userId);
    const courseUnlocked = enr && !enr.isExpired && enr.courseId === courseId;

    return slabs.map((slab, idx) => {
      const p = progMap[slab.id] || { materialCompleted: false, passed: false, bestPct: 0, attempts: 0 };
      let unlocked = false;
      if (courseUnlocked) {
        if (idx === 0) unlocked = true;
        else {
          const prevSlab = slabs[idx - 1];
          const prevProg = progMap[prevSlab.id];
          unlocked = Boolean(prevProg && prevProg.passed);
        }
      }
      const status = !courseUnlocked
        ? 'subscription_locked'
        : p.passed
          ? 'passed'
          : !unlocked
            ? 'locked'
            : p.materialCompleted
              ? 'ready_for_test'
              : 'unlocked';

      return {
        ...slab,
        unlocked,
        materialCompleted: Boolean(p.materialCompleted),
        passed: Boolean(p.passed),
        bestPct: p.bestPct || 0,
        attempts: p.attempts || 0,
        status
      };
    });
  }

  function markMaterialCompleted(userId, slabId) {
    const state = loadState();
    if (!state.topicProgress[userId]) state.topicProgress[userId] = {};
    const prev = state.topicProgress[userId][slabId] || {};
    state.topicProgress[userId][slabId] = {
      ...prev,
      materialCompleted: true,
      materialCompletedAt: new Date().toISOString()
    };
    saveState(state);
    return state.topicProgress[userId][slabId];
  }

  function recordTestAttempt({ userId, userName, courseId, slabId, subject, topic, score, total }) {
    const state = loadState();
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const slabs = getSlabsForCourse(courseId);
    const slab = slabs.find(s => s.id === slabId);
    const passingPct = slab?.passingPct ?? state.settings.defaultPassingPct ?? 40;
    const maxRetakes = slab?.maxRetakes ?? state.settings.defaultMaxRetakes ?? 3;

    if (!state.topicProgress[userId]) state.topicProgress[userId] = {};
    const prev = state.topicProgress[userId][slabId] || { materialCompleted: true, passed: false, bestPct: 0, attempts: 0 };
    const attemptNo = (prev.attempts || 0) + 1;
    const passed = pct >= passingPct;

    state.topicProgress[userId][slabId] = {
      ...prev,
      materialCompleted: true,
      attempts: attemptNo,
      bestPct: Math.max(prev.bestPct || 0, pct),
      passed: prev.passed || passed,
      lastAttemptAt: new Date().toISOString()
    };

    const attempt = {
      id: 'att_' + Date.now().toString(36),
      userId,
      userName: userName || state.users[userId]?.fullName || 'Student',
      courseId,
      slabId,
      subject: subject || slab?.subject || 'General',
      topic: topic || slab?.title || 'Daily Test',
      score,
      total,
      pct,
      passed,
      passingPct,
      attemptNo,
      maxRetakes,
      yearMonth: currentYearMonth(),
      ts: new Date().toISOString()
    };
    state.testAttempts.unshift(attempt);
    saveState(state);

    // Determine if next slab unlocked
    const idx = slabs.findIndex(s => s.id === slabId);
    const nextSlab = idx >= 0 && idx + 1 < slabs.length ? slabs[idx + 1] : null;
    return { attempt, passed, passingPct, maxRetakes, nextSlabUnlocked: passed ? nextSlab : null };
  }

  /* ── Daily Learning Time Tracker ── */
  function addLearningSeconds(userId, seconds, dateStr = todayKey()) {
    const state = loadState();
    if (!state.learningLogs[userId]) state.learningLogs[userId] = {};
    const ym = dateStr.slice(0, 7);
    const cur = state.learningLogs[userId][dateStr] || { seconds: 0, yearMonth: ym };
    cur.seconds += Math.max(0, Math.round(seconds));
    cur.yearMonth = ym;
    state.learningLogs[userId][dateStr] = cur;
    saveState(state);
    return getDailyLearningStats(userId, dateStr);
  }

  function getDailyLearningStats(userId, dateStr = todayKey()) {
    const state = loadState();
    const minSecs = (state.settings.dailyMinMinutes || 60) * 60;
    const targetSecs = (state.settings.dailyTargetMinutes || 180) * 60;
    const rec = state.learningLogs[userId]?.[dateStr] || { seconds: 0 };
    const secs = rec.seconds || 0;
    const mins = Math.floor(secs / 60);
    const hours = +(secs / 3600).toFixed(2);
    const minPct = Math.min(100, Math.round((secs / minSecs) * 100));
    const targetPct = Math.min(100, Math.round((secs / targetSecs) * 100));
    const goalMet = secs >= minSecs;

    // 7-day history
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const k = offsetDateKey(-i);
      const s = state.learningLogs[userId]?.[k]?.seconds || 0;
      last7.push({ date: k, mins: Math.floor(s / 60), met: s >= minSecs });
    }

    return { seconds: secs, minutes: mins, hours, minPct, targetPct, goalMet, last7 };
  }

  function getMonthlyLearningSummary(userId, yearMonth = currentYearMonth()) {
    const state = loadState();
    const logs = state.learningLogs[userId] || {};
    const minSecs = (state.settings.dailyMinMinutes || 60) * 60;
    let totalSeconds = 0;
    let activeDays = 0;
    let goalMetDays = 0;
    Object.entries(logs).forEach(([dateKey, entry]) => {
      if ((entry.yearMonth || dateKey.slice(0, 7)) === yearMonth) {
        totalSeconds += entry.seconds || 0;
        if ((entry.seconds || 0) > 0) activeDays++;
        if ((entry.seconds || 0) >= minSecs) goalMetDays++;
      }
    });
    return {
      yearMonth,
      totalSeconds,
      hours: +(totalSeconds / 3600).toFixed(1),
      activeDays,
      goalMetDays
    };
  }

  /* ── 4-Tier Performance & Analytics ── */
  function classifyPerformance(pct) {
    const val = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    return PERFORMANCE_TIERS.find(t => val >= t.min && val <= t.max) || PERFORMANCE_TIERS[0];
  }

  function getStudentPerformanceReport(userId, yearMonth = null) {
    const state = loadState();
    const attempts = state.testAttempts.filter(a => a.userId === userId && (!yearMonth || a.yearMonth === yearMonth));
    const avgPct = attempts.length
      ? Math.round(attempts.reduce((s, a) => s + a.pct, 0) / attempts.length)
      : 0;

    // Subject breakdown
    const bySubject = {};
    attempts.forEach(a => {
      if (!bySubject[a.subject]) bySubject[a.subject] = { subject: a.subject, count: 0, totalPct: 0, passed: 0 };
      bySubject[a.subject].count++;
      bySubject[a.subject].totalPct += a.pct;
      if (a.passed) bySubject[a.subject].passed++;
    });
    const subjectStats = Object.values(bySubject).map(s => {
      const avg = Math.round(s.totalPct / s.count);
      return { ...s, avgPct: avg, tier: classifyPerformance(avg) };
    });

    const weakSubjects = subjectStats.filter(s => s.avgPct < 50);
    const weakTopics = attempts.filter(a => a.pct < 50).map(a => ({ topic: a.topic, subject: a.subject, pct: a.pct }));
    const learning = getMonthlyLearningSummary(userId, yearMonth || currentYearMonth());

    return {
      userId,
      attemptsCount: attempts.length,
      passedCount: attempts.filter(a => a.passed).length,
      avgPct,
      tier: classifyPerformance(avgPct),
      subjectStats,
      weakSubjects,
      weakTopics,
      learningHours: learning.hours,
      activeDays: learning.activeDays,
      goalMetDays: learning.goalMetDays,
      attempts
    };
  }

  /* ── Monthly Leaderboard & Awards ── */
  function getMonthlyLeaderboard(yearMonth = currentYearMonth(), courseFilter = 'all') {
    const state = loadState();
    const students = Object.values(state.users).filter(u => u.role === 'student');
    const rows = students.map(stu => {
      const enr = getEnrollment(stu.id);
      if (courseFilter !== 'all' && enr?.courseId !== courseFilter) return null;
      const perf = getStudentPerformanceReport(stu.id, yearMonth);
      const hrsScore = Math.min(100, Math.round((perf.learningHours / 30) * 100));
      const consScore = Math.min(100, Math.round((perf.goalMetDays / 20) * 100));
      const composite = Math.round(perf.avgPct * 0.6 + hrsScore * 0.25 + consScore * 0.15);
      return {
        userId: stu.id,
        fullName: stu.fullName || stu.email || 'Student',
        admissionId: stu.admissionId || 'Pending',
        courseId: enr?.courseId || '',
        courseTitle: enr?.courseTitle || 'Unenrolled',
        avgPct: perf.avgPct,
        testsTaken: perf.attemptsCount,
        learningHours: perf.learningHours,
        goalMetDays: perf.goalMetDays,
        compositeScore: composite,
        tier: classifyPerformance(perf.avgPct)
      };
    }).filter(Boolean);

    rows.sort((a, b) => b.compositeScore - a.compositeScore || b.avgPct - a.avgPct || b.learningHours - a.learningHours);
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }

  function announceMonthlyAward({ yearMonth, userId, studentName, admissionId, courseTitle, rank, avgPct, learningHours, consistencyDays, compositeScore, prizeTitle, prizeAmount }) {
    const state = loadState();
    const entry = {
      id: 'awd_' + Date.now().toString(36),
      yearMonth,
      rank: Number(rank || 1),
      userId,
      studentName,
      admissionId,
      courseTitle,
      avgPct: Number(avgPct || 0),
      learningHours: Number(learningHours || 0),
      consistencyDays: Number(consistencyDays || 0),
      compositeScore: Number(compositeScore || 0),
      prizeTitle: prizeTitle || 'Monthly Excellence Award',
      prizeAmount: Number(prizeAmount || 0),
      announcedAt: new Date().toISOString()
    };
    state.monthlyAwards.unshift(entry);
    saveState(state);
    return entry;
  }

  function getMonthlyAwards(yearMonth = null) {
    const state = loadState();
    const list = state.monthlyAwards || [];
    return yearMonth ? list.filter(a => a.yearMonth === yearMonth) : list;
  }

  /* ── Admin Settings & Staff / Teacher Assignment Helpers ── */
  function updateSettings(patch) {
    const state = loadState();
    state.settings = { ...state.settings, ...patch };
    saveState(state);
    return state.settings;
  }

  function formatINR(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }

  window.DrPlatform = {
    PERFORMANCE_TIERS,
    loadState,
    saveState,
    escHtml,
    formatINR,
    todayKey,
    currentYearMonth,
    getCurrentUser,
    updateUserProfile,
    generateAdmissionId,
    completeAdmissionPayment,
    requiresAdmissionPayment,
    getCourses,
    getEligibleCourses,
    upsertCourse,
    toggleCourseActive,
    getEnrollment,
    activateCourseSubscription,
    setEnrollmentExpiry,
    getSlabsForCourse,
    saveSlab,
    deleteSlab,
    getSlabsWithStatus,
    markMaterialCompleted,
    recordTestAttempt,
    addLearningSeconds,
    getDailyLearningStats,
    getMonthlyLearningSummary,
    classifyPerformance,
    getStudentPerformanceReport,
    getMonthlyLeaderboard,
    announceMonthlyAward,
    getMonthlyAwards,
    updateSettings
  };
})();
