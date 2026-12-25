/**
 * ═══════════════════════════════════════════════════════════════
 *  Dr.AIMSS  —  Supabase Auth Module  v5.0  (Security Hardened)
 *
 *  EXPORTS (window.DrAuth)
 *    signIn(email, password, expectedRole, meta?)  → Promise
 *    signUp(email, password, role, opts?)          → Promise
 *      opts = { teacherCode, institutionCode }
 *    guardPage(expectedRole)                       → async, redirects
 *    signOut()                                     → Promise
 *    getUser()                                     → cached user or null
 *    getRole()                                     → cached role or null
 *    getInstitutionId()                            → institution_id or null
 *    getLoginMeta()                                → { loginType, teamName } or null
 *    getClient()                                   → supabase client
 *
 *  SECURITY v5.0 CHANGES:
 *    ✅ Client-side login rate limiting (5 fails → 10 min lockout per portal)
 *    ✅ Registration codes validated via Supabase RPC (server-side) + fallback
 *    ✅ File upload extension blocking
 *    ✅ Session fixation protection on logout
 *    ✅ Strict role validation
 * ═══════════════════════════════════════════════════════════════
 */

(function () {
  'use strict';

  /* ── Config ─────────────────────────────────────────────────── */
  const SUPABASE_URL  = 'https://pgrjzsqylhchmelmwhkv.supabase.co';
  const SUPABASE_KEY  = 'sb_publishable_iw8Pmvpylj0rGyl5Bs_19w_SEdfUdYh';

  // Teacher & Admin registration codes are verified server-side via Supabase RPC
  // (verify_registration_code in security_hardening_migration.sql) — zero client secrets.

  /* ── Rate Limiting Config ───────────────────────────────────── */
  const MAX_FAILS      = 5;        // lock after this many consecutive failures
  const LOCKOUT_MS     = 10 * 60 * 1000; // 10 minutes

  /* ── File Upload Security ───────────────────────────────────── */
  const BLOCKED_EXTENSIONS = /\.(exe|sh|bat|cmd|msi|ps1|vbs|js|html|htm|php|py|rb|pl|cgi|jar|war|asp|aspx|cfm|htaccess|htpasswd|env|sql|db|sqlite|pem|key|cert|crt)$/i;
  const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/', 'application/pdf',
    'application/msword', 'application/vnd.openxmlformats',
    'application/vnd.ms-', 'text/plain'];

  /* ── Init Supabase client (singleton) ──────────────────────── */
  function getClient() {
    if (window.__supabaseClient) return window.__supabaseClient;
    if (!window.supabase?.createClient) {
      console.error('[DrAuth] Supabase CDN not loaded.');
      return null;
    }
    window.__supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return window.__supabaseClient;
  }

  /* ── Internal cache ─────────────────────────────────────────── */
  let _cachedUser        = null;
  let _cachedRole        = null;
  let _cachedInstitution = null;
  let _cachedBoard       = null;
  let _cachedClassName   = null;
  let _loginMeta         = null;

  /* ══════════════════════════════════════════════════════════════
     RATE LIMITING — per portal (student/teacher/admin), per browser
  ══════════════════════════════════════════════════════════════ */
  function _getRateLimitKey(role) {
    return `draimss_fails_${role}`;
  }
  function _getLockoutKey(role) {
    return `draimss_lock_${role}`;
  }

  function checkRateLimit(role) {
    const lockUntil = parseInt(sessionStorage.getItem(_getLockoutKey(role)) || '0');
    if (lockUntil && Date.now() < lockUntil) {
      const mins = Math.ceil((lockUntil - Date.now()) / 60000);
      return {
        locked: true,
        error: `Too many failed login attempts. Try again in ${mins} minute${mins !== 1 ? 's' : ''}.`
      };
    }
    // If lockout expired, clear it
    if (lockUntil && Date.now() >= lockUntil) {
      sessionStorage.removeItem(_getLockoutKey(role));
      sessionStorage.removeItem(_getRateLimitKey(role));
    }
    return { locked: false };
  }

  function recordFailedAttempt(role) {
    const key     = _getRateLimitKey(role);
    const current = parseInt(sessionStorage.getItem(key) || '0') + 1;
    sessionStorage.setItem(key, current);
    if (current >= MAX_FAILS) {
      sessionStorage.setItem(_getLockoutKey(role), Date.now() + LOCKOUT_MS);
    }
    return current;
  }

  function clearFailedAttempts(role) {
    sessionStorage.removeItem(_getRateLimitKey(role));
    sessionStorage.removeItem(_getLockoutKey(role));
  }

  /* ── Fetch profile from DB ──────────────────────────────────── */
  async function fetchProfile(supabase, userId) {
    const { data, error } = await supabase
      .from('profiles')
      .select('role, institution_id, board, class_name')
      .eq('id', userId)
      .single();
    if (error || !data) return null;
    return data; // { role, institution_id, board, class_name }
  }

  /* ══════════════════════════════════════════════════════════════
     FILE VALIDATION — call before upload
  ══════════════════════════════════════════════════════════════ */
  function validateFile(file) {
    if (!file) return { ok: false, error: 'No file selected.' };

    // Block dangerous extensions
    if (BLOCKED_EXTENSIONS.test(file.name)) {
      return { ok: false, error: `File type ".${file.name.split('.').pop()}" is not allowed for security reasons.` };
    }

    // Check MIME type (best-effort, browsers can lie but this catches accidents)
    const mimeOk = ALLOWED_MIME_PREFIXES.some(prefix => file.type.startsWith(prefix))
                   || file.type === '' // some video/audio files have empty MIME
                   || file.type === 'application/octet-stream'; // chunked files
    if (!mimeOk && file.type !== '') {
      // Only warn — don't block — MIME is not reliable enforcement
      console.warn('[DrAuth] Unexpected MIME type:', file.type, 'for file:', file.name);
    }

    return { ok: true };
  }

  /* ══════════════════════════════════════════════════════════════
     SIGN UP — with institution support
  ══════════════════════════════════════════════════════════════ */
  async function signUp(email, password, role, opts = {}) {
    const supabase = getClient();
    if (!supabase) return { success: false, error: 'Auth service unavailable.' };

    const { teacherCode = '', institutionCode = '', adminCode = '', institutionName = '', extraFields = {} } = opts;

    const instId = (institutionCode || '').trim().toUpperCase();

    // ── Admin self-registration (server-side verified) ──
    if (role === 'admin') {
      if (!adminCode || adminCode.trim().length < 4) {
        return { success: false, error: 'Please enter the Headmaster Registration Code.' };
      }
      if (!instId || instId.length < 3) {
        return { success: false, error: 'Please enter a School Code (min 3 characters).' };
      }
      try {
        const { data: ok, error: rpcErr } = await supabase.rpc('verify_registration_code', {
          p_role: 'admin',
          p_code: adminCode.trim(),
          p_institution_id: instId
        });
        if (rpcErr || ok !== true) {
          return { success: false, error: 'Invalid or unconfigured Headmaster Registration Code.' };
        }
      } catch (_) {
        return { success: false, error: 'Registration code verification failed.' };
      }
    }

    // ── Teacher registration (server-side verified) ──
    if (role === 'teacher') {
      if (!teacherCode || teacherCode.trim().length < 4) {
        return { success: false, error: 'Please enter your Teacher Registration Code.' };
      }
      try {
        const { data: ok, error: rpcErr } = await supabase.rpc('verify_registration_code', {
          p_role: 'teacher',
          p_code: teacherCode.trim(),
          p_institution_id: instId
        });
        if (rpcErr || ok !== true) {
          return { success: false, error: 'Invalid teacher registration code. Contact your academy admin.' };
        }
      } catch (_) {
        return { success: false, error: 'Teacher registration verification failed.' };
      }
    }

    // Institution code required for teacher + student
    if (role !== 'admin' && (!instId || instId.length < 3)) {
      return { success: false, error: 'Please enter a valid School / Institution Code.' };
    }

    if (!['student', 'teacher', 'admin', 'staff'].includes(role)) {
      return { success: false, error: 'Invalid role selected.' };
    }

    // Sign up
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { role, institution_id: instId, institution_name: institutionName.trim() }
      }
    });

    if (error) {
      if (error.message.includes('already registered') || error.message.includes('User already registered')) {
        return { success: false, error: 'This email is already registered. Please sign in instead.' };
      }
      if (error.message.includes('Password should be')) {
        return { success: false, error: 'Password must be at least 8 characters.' };
      }
      return { success: false, error: error.message };
    }

    const user = data?.user;
    if (!user) return { success: false, error: 'Signup failed. Please try again.' };

    // Upsert profile with role + institution_id + extra fields
    try {
      await supabase.from('profiles').upsert({
        id: user.id,
        role,
        institution_id: instId,
        institution_name: institutionName.trim() || null,
        email,
        ...extraFields
      }, { onConflict: 'id' });
    } catch (_) { /* non-blocking */ }

    const needsConfirmation = !data.session;
    if (needsConfirmation) {
      return {
        success: true,
        needsConfirmation: true,
        message: 'Account created! Please check your email to verify, then sign in.'
      };
    }

    _cachedUser        = user;
    _cachedRole        = role;
    _cachedInstitution = instId;
    return { success: true, user, role, institutionId: instId, needsConfirmation: false };
  }

  /* ══════════════════════════════════════════════════════════════
     SIGN IN — existing users
  ══════════════════════════════════════════════════════════════ */
  async function signIn(email, password, expectedRole, meta = null) {
    const supabase = getClient();
    if (!supabase) return { success: false, error: 'Auth service unavailable.' };

    // ── Rate limit check ──
    const rateCheck = checkRateLimit(expectedRole);
    if (rateCheck.locked) return { success: false, error: rateCheck.error };

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      recordFailedAttempt(expectedRole);
      if (error.message.includes('Invalid login credentials')) {
        const fails = parseInt(sessionStorage.getItem(_getRateLimitKey(expectedRole)) || '0');
        const remaining = MAX_FAILS - fails;
        const hint = remaining > 0 ? ` (${remaining} attempt${remaining !== 1 ? 's' : ''} remaining before lockout)` : '';
        return { success: false, error: `Incorrect email or password.${hint}` };
      }
      if (error.message.includes('Email not confirmed')) {
        return { success: false, error: 'Please verify your email first, then sign in.' };
      }
      return { success: false, error: error.message };
    }

    const user = data?.user;
    if (!user) {
      recordFailedAttempt(expectedRole);
      return { success: false, error: 'Login failed. Please try again.' };
    }

    // Fetch role + institution from DB
    let profile = await fetchProfile(supabase, user.id);

    // ── Backward compatibility: old accounts may not have a profiles row ──
    // Fall back to user_metadata (set at original signup via options.data)
    if (!profile || !profile.role) {
      const meta_role = user.user_metadata?.role || user.app_metadata?.role || null;
      const meta_inst = user.user_metadata?.institution_id || null;

      if (meta_role && meta_role === expectedRole) {
        // Auto-repair: create the missing profiles row silently
        try {
          await supabase.from('profiles').upsert({
            id:             user.id,
            role:           meta_role,
            institution_id: meta_inst || '',
            email:          user.email
          }, { onConflict: 'id' });
        } catch(_) { /* non-blocking */ }
        // Use metadata as the profile for this session
        profile = { role: meta_role, institution_id: meta_inst };
      } else if (!meta_role) {
        // Security: fail closed — never auto-promote roleless accounts to admin/teacher
        await supabase.auth.signOut();
        recordFailedAttempt(expectedRole);
        return {
          success: false,
          error: 'Account role is not provisioned. Contact your academy administrator.'
        };
      } else {
        // Has metadata role but it doesn't match this portal — wrong portal
        await supabase.auth.signOut();
        const portalMap = { teacher: 'Teacher Login', student: 'Student Login', admin: 'Admin Login' };
        return {
          success: false,
          error: `This is a ${meta_role} account. Please use the ${portalMap[meta_role] || meta_role} page.`
        };
      }
    }

    if (profile.role !== expectedRole) {
      await supabase.auth.signOut();
      recordFailedAttempt(expectedRole);
      const portalMap = { teacher: 'Teacher Login', student: 'Student Login', admin: 'Admin Login' };
      return {
        success: false,
        error: `This is a ${profile.role} account. Please use the ${portalMap[profile.role] || profile.role} page.`
      };
    }

    // ── Login successful — clear failed attempts ──
    clearFailedAttempts(expectedRole);

    // If profile has no institution_id but meta carries one, update the profile now
    const metaInstId = meta?.institutionCode
      ? meta.institutionCode.trim().toUpperCase()
      : null;

    let finalInstId = profile.institution_id || metaInstId || null;

    // Update profile institution_id if it was missing
    if (!profile.institution_id && finalInstId) {
      try {
        await supabase.from('profiles').update({ institution_id: finalInstId })
          .eq('id', user.id);
      } catch(_) { /* non-blocking */ }
    }

    _cachedUser        = user;
    _cachedRole        = profile.role;
    _cachedInstitution = finalInstId;

    // Store login metadata (team name etc.)
    if (meta) {
      _loginMeta = meta;
      try { sessionStorage.setItem('draimss_login_meta', JSON.stringify(meta)); } catch(_) {}
    }

    // Store institution in sessionStorage for use on dashboard pages
    if (_cachedInstitution) {
      try { sessionStorage.setItem('draimss_institution_id', _cachedInstitution); } catch(_) {}
    }

    // Log login event (best-effort)
    try {
      await supabase.from('activity_log').insert({
        user_id:    user.id,
        user_email: user.email,
        role:       profile.role,
        institution_id: finalInstId,
        event:      'login',
        meta:       meta ? JSON.stringify(meta) : null,
        created_at: new Date().toISOString()
      });
    } catch(_) { /* non-blocking */ }

    return { success: true, user, role: profile.role, institutionId: finalInstId };
  }

  /* ══════════════════════════════════════════════════════════════
     GUARD PAGE — protect dashboard pages
     Retries session fetch up to 10 times (x300ms) to handle the
     Supabase session-restore race condition on fresh page loads.
  ══════════════════════════════════════════════════════════════ */
  async function guardPage(expectedRole) {
    const supabase = getClient();
    const portalMap = { teacher: 'teacher-login.html', student: 'student-login.html', admin: 'admin-login.html', staff: 'admission.html' };
    const loginPage = portalMap[expectedRole] || 'login.html';

    if (!supabase) { window.location.href = loginPage; return; }

    // ── Retry loop: session may not be immediately available on fresh page loads ──
    let session = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const { data, error } = await supabase.auth.getSession();
      if (!error && data && data.session) {
        session = data.session;
        break;
      }
      if (attempt < 9) await new Promise(function(r) { setTimeout(r, 300); });
    }

    if (!session) { window.location.href = loginPage; return; }

    const user    = session.user;
    let profile = await fetchProfile(supabase, user.id);

    // ── Backward compatibility: fall back to JWT metadata for old accounts ──
    if (!profile || !profile.role) {
      const meta_role = user.user_metadata && user.user_metadata.role
                      ? user.user_metadata.role
                      : (user.app_metadata && user.app_metadata.role ? user.app_metadata.role : null);
      const meta_inst = user.user_metadata && user.user_metadata.institution_id
                      ? user.user_metadata.institution_id : null;
      if (meta_role && meta_role === expectedRole) {
        // Auto-repair the missing profiles row
        try {
          await supabase.from('profiles').upsert({
            id: user.id, role: meta_role,
            institution_id: meta_inst || '', email: user.email
          }, { onConflict: 'id' });
        } catch(_) {}
        profile = { role: meta_role, institution_id: meta_inst, board: null, class_name: null };
      } else if (meta_role && meta_role !== expectedRole) {
        // Wrong portal — redirect to their correct portal
        await supabase.auth.signOut();
        window.location.href = portalMap[meta_role] || loginPage;
        return;
      } else {
        // Security: fail closed — never grant dashboard access without a verified DB/JWT role
        await supabase.auth.signOut();
        window.location.href = loginPage;
        return;
      }
    }

    if (profile.role !== expectedRole) {
      await supabase.auth.signOut();
      window.location.href = portalMap[profile.role] || loginPage;
      return;
    }

    _cachedUser        = user;
    _cachedRole        = profile.role;
    _cachedInstitution = profile.institution_id || null;
    // Always trust DB first — localStorage only as last-resort fallback
    _cachedBoard       = profile.board      || localStorage.getItem('student-board') || null;
    _cachedClassName   = profile.class_name || localStorage.getItem('student-class') || null;

    // Sync DB values back to localStorage + sessionStorage so all pages stay consistent
    try {
      if (profile.board) {
        sessionStorage.setItem('draimss_student_board', profile.board);
        localStorage.setItem('student-board', profile.board);
      } else if (_cachedBoard) {
        sessionStorage.setItem('draimss_student_board', _cachedBoard);
      }
      if (profile.class_name) {
        sessionStorage.setItem('draimss_student_class', profile.class_name);
        localStorage.setItem('student-class', profile.class_name);
      } else if (_cachedClassName) {
        sessionStorage.setItem('draimss_student_class', _cachedClassName);
      }
    } catch(_) {}

    // Restore login meta from session storage
    try {
      const raw = sessionStorage.getItem('draimss_login_meta');
      if (raw) _loginMeta = JSON.parse(raw);
    } catch(_) {}

    // Restore institution from session storage as fallback
    if (!_cachedInstitution) {
      try { _cachedInstitution = sessionStorage.getItem('draimss_institution_id'); } catch(_) {}
    }

    // Auto-fill UI elements
    document.querySelectorAll('[data-auth-email]').forEach(function(el) { el.textContent = user.email || ''; });
    document.querySelectorAll('[data-auth-role]').forEach(function(el) {
      el.textContent = profile.role.charAt(0).toUpperCase() + profile.role.slice(1);
    });
    document.querySelectorAll('[data-auth-institution]').forEach(function(el) {
      el.textContent = _cachedInstitution || '—';
    });

    return { user, role: profile.role, institutionId: _cachedInstitution, board: _cachedBoard, className: _cachedClassName };
  }

  /* ══════════════════════════════════════════════════════════════
     SIGN OUT
  ══════════════════════════════════════════════════════════════ */
  async function signOut() {
    const supabase = getClient();
    if (supabase) await supabase.auth.signOut();
    _cachedUser        = null;
    _cachedRole        = null;
    _cachedInstitution = null;
    _cachedBoard       = null;
    _cachedClassName   = null;
    _loginMeta         = null;
    try {
      sessionStorage.removeItem('draimss_login_meta');
      sessionStorage.removeItem('draimss_institution_id');
      sessionStorage.removeItem('draimss_student_board');
      sessionStorage.removeItem('draimss_student_class');
      // Clear any rate limit state on intentional logout
      ['student','teacher','admin'].forEach(r => {
        sessionStorage.removeItem(`draimss_fails_${r}`);
        sessionStorage.removeItem(`draimss_lock_${r}`);
      });
    } catch(_) {}
    window.location.href = 'login.html';
  }

  /* ── Public API ─────────────────────────────────────────────── */
  window.DrAuth = {
    signIn,
    signUp,
    guardPage,
    signOut,
    validateFile,
    getUser:          () => _cachedUser,
    getRole:          () => _cachedRole,
    getInstitutionId: () => _cachedInstitution,
    getLoginMeta:     () => _loginMeta,
    getClient,
    // Setters — let pages with custom guards populate the cache
    setInstitutionId: (id) => { _cachedInstitution = id || null; try { if (id) sessionStorage.setItem('draimss_institution_id', id); } catch(_) {} },
    setRole:          (r)  => { _cachedRole = r || null; },
    // Student profile fields
    getBoard:     () => _cachedBoard     || sessionStorage.getItem('draimss_student_board') || localStorage.getItem('student-board') || null,
    getClassName: () => _cachedClassName || sessionStorage.getItem('draimss_student_class') || localStorage.getItem('student-class') || null,
  };

  /* ── Auto-wire logout buttons ───────────────────────────────── */
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-logout]').forEach(btn => {
      btn.addEventListener('click', e => { e.preventDefault(); signOut(); });
    });
  });

})();
