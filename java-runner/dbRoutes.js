const express = require('express');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

function sha256(plain) {
  return crypto.createHash('sha256').update(String(plain || ''), 'utf8').digest('hex');
}

function createDbRouter({ API_SECRET }) {
  const router = express.Router();

  // Accept both application/json and text/plain JSON payloads (backward-compatible with Apps Script client fetch)
  router.use(express.json({ limit: '4mb', type: ['application/json', 'text/plain'] }));

  const stripQuotes = (v) => String(v || '').trim().replace(/^['"]+|['"]+$/g, '').trim();

  const SUPABASE_URL = stripQuotes(process.env.SUPABASE_URL)
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '')
    .replace(/\/+$/, '');
  const SUPABASE_SERVICE_ROLE_KEY = stripQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const EXPECTED_SECRET = stripQuotes(API_SECRET);

  let supabaseConfigError = '';
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    supabaseConfigError =
      'Supabase is not configured on this runner (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).';
  } else if (!/^https?:\/\//i.test(SUPABASE_URL)) {
    supabaseConfigError =
      'Invalid SUPABASE_URL format. It must start with https:// (e.g. https://<project-ref>.supabase.co).';
  } else if (SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_publishable_')) {
    supabaseConfigError =
      'Wrong Supabase key configured: SUPABASE_SERVICE_ROLE_KEY must be the Secret key (sb_secret_...) or legacy service_role key, NOT the publishable key.';
  }

  let supabase = null;
  if (!supabaseConfigError) {
    try {
      supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch (initErr) {
      supabaseConfigError = `Failed to initialize Supabase client: ${initErr?.message || initErr}`;
    }
  }

  function formatDbError(err, fallback) {
    const rawMsg = String(err?.message || err || fallback || 'Database error');
    const code = String(err?.code || '');
    const details = String(err?.details || '');
    const hint = String(err?.hint || '');
    const lower = `${rawMsg} ${details} ${hint}`.toLowerCase();

    if (
      code === '42P01' ||
      code === 'PGRST205' ||
      lower.includes('could not find the table') ||
      (lower.includes('relation') && lower.includes('does not exist'))
    ) {
      return `Database table missing (${rawMsg}). Run supabase/schema.sql in Supabase Dashboard -> SQL Editor.`;
    }
    if (lower.includes('invalid api key') || lower.includes('jwt') || lower.includes('unauthorized')) {
      return `Supabase rejected SUPABASE_SERVICE_ROLE_KEY (${rawMsg}). Copy the Secret key (sb_secret_...) or legacy service_role key into Render env vars.`;
    }
    if (lower.includes('fetch failed') || lower.includes('enotfound') || lower.includes('econnrefused')) {
      return `Could not reach Supabase at ${SUPABASE_URL} (${rawMsg}). Verify SUPABASE_URL is https://<project-ref>.supabase.co without /rest/v1/.`;
    }
    if (lower.includes('permission denied')) {
      return `Supabase permission denied (${rawMsg}). Verify you used the Secret key (sb_secret_...) or service_role key.`;
    }
    return code ? `${rawMsg} [${code}]` : rawMsg;
  }

  if (supabaseConfigError) {
    console.error('[dbRoutes] Supabase config error:', supabaseConfigError);
  }

  // Enforce API secret on all /api/db requests
  router.use((req, res, next) => {
    const apiKey = stripQuotes(req.headers['x-api-key']);
    if (!EXPECTED_SECRET || apiKey !== EXPECTED_SECRET) {
      return res.status(403).json({
        success: false,
        error: 'Request unauthorized. Please contact the administrator.',
      });
    }
    if (!supabase) {
      console.error('[dbRoutes] Unavailable:', supabaseConfigError);
      return res.status(503).json({
        success: false,
        error: 'Database service is temporarily unavailable. Please try again later.',
      });
    }
    next();
  });

  async function detectMultiStudentProxy(regNo, personalEmail, deviceId) {
    const cleanReg = String(regNo || '').trim().toUpperCase();
    const cleanMail = String(personalEmail || '').trim().toLowerCase();
    const cleanDev = String(deviceId || '').trim();
    const hasValidDev = Boolean(cleanDev && cleanDev !== 'UNKNOWN');

    if (!cleanMail && !hasValidDev) {
      return { isFlagged: false, otherRegs: [], message: 'CLEAR' };
    }

    const otherRegsSet = new Set();
    const queries = [];
    if (cleanMail) {
      queries.push(
        supabase.from('login_audit').select('reg_no').neq('reg_no', cleanReg).eq('personal_email', cleanMail),
        supabase.from('submissions').select('reg_no').neq('reg_no', cleanReg).eq('personal_email', cleanMail)
      );
    }
    if (hasValidDev) {
      queries.push(
        supabase.from('login_audit').select('reg_no').neq('reg_no', cleanReg).eq('device_id', cleanDev),
        supabase.from('submissions').select('reg_no').neq('reg_no', cleanReg).eq('device_id', cleanDev)
      );
    }

    const results = await Promise.all(queries);
    for (const res of results) {
      for (const r of res.data || []) {
        const reg = String(r.reg_no || '').trim().toUpperCase();
        if (reg && reg !== cleanReg) otherRegsSet.add(reg);
      }
    }

    const otherRegs = Array.from(otherRegsSet);
    if (otherRegs.length > 0) {
      return {
        isFlagged: true,
        otherRegs,
        message: 'FLAGGED: Shared Mail ID / Device also used for RegNo(s): ' + otherRegs.join(', '),
      };
    }
    return { isFlagged: false, otherRegs: [], message: 'CLEAR' };
  }

  async function loginUserManual({ email, regNo, personalEmail, deviceId, portalRole }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanReg = String(regNo || '').trim().toUpperCase();
    const cleanPersonalMail = String(personalEmail || '').trim().toLowerCase();
    const cleanDeviceId = String(deviceId || '').trim();
    const requestedRole = String(portalRole || '').trim().toUpperCase();

    if (!cleanEmail) {
      return { role: 'UNAUTHORIZED', error: 'Access Denied: Email address is required.' };
    }

    if (requestedRole === 'FACULTY' || (!requestedRole && !cleanReg)) {
      const { data: facultyRows, error } = await supabase
        .from('faculty')
        .select('*')
        .eq('email', cleanEmail)
        .limit(1);

      if (error) throw error;
      if (facultyRows && facultyRows.length > 0) {
        const f = facultyRows[0];
        return {
          role: 'FACULTY',
          email: cleanEmail,
          name: f.name || cleanEmail,
          department: f.department || 'Department of Computer Applications',
          section: f.section ? String(f.section).trim().toUpperCase() : 'ALL',
          batch: f.batch ? String(f.batch).trim().toUpperCase() : 'ALL',
        };
      }
      if (requestedRole === 'FACULTY') {
        return {
          role: 'UNAUTHORIZED',
          error: `Access Denied: Official Email (${cleanEmail}) is not authorized in the Faculty table. Please contact the administrator.`,
        };
      }
    }

    if (!cleanReg) {
      return {
        role: 'UNAUTHORIZED',
        error: 'Access Denied: Reg No is required. Please check credentials with your course teacher.',
      };
    }

    const { data: studentMatch, error: stuErr } = await supabase
      .from('students')
      .select('*')
      .eq('email', cleanEmail)
      .eq('reg_no', cleanReg)
      .limit(1);

    if (stuErr) throw stuErr;

    if (studentMatch && studentMatch.length > 0) {
      const s = studentMatch[0];
      const proxyCheck = await detectMultiStudentProxy(cleanReg, cleanPersonalMail, cleanDeviceId);

      await supabase.from('login_audit').insert({
        timestamp: new Date().toISOString(),
        official_email: cleanEmail,
        reg_no: cleanReg,
        student_name: s.name || cleanEmail,
        personal_email: cleanPersonalMail,
        device_id: cleanDeviceId || 'UNKNOWN',
        other_reg_nos: proxyCheck.otherRegs.join(', '),
        status: proxyCheck.isFlagged ? 'FLAGGED: MULTI-STUDENT PROXY' : 'CLEAR',
      });

      return {
        role: 'STUDENT',
        email: cleanEmail,
        personalEmail: cleanPersonalMail,
        deviceId: cleanDeviceId,
        multiStudentAlert: proxyCheck.isFlagged ? proxyCheck.message : '',
        regNo: cleanReg,
        name: s.name || cleanEmail,
        department: s.department || 'Department of Computer Applications',
        section: s.section ? String(s.section).trim().toUpperCase() : 'A',
        batch: s.batch ? String(s.batch).trim().toUpperCase() : 'A',
      };
    }

    const [{ data: byEmail }, { data: byReg }] = await Promise.all([
      supabase.from('students').select('reg_no').eq('email', cleanEmail).limit(1),
      supabase.from('students').select('email').eq('reg_no', cleanReg).limit(1),
    ]);

    if (byEmail && byEmail.length > 0) {
      return {
        role: 'UNAUTHORIZED',
        error: `Access Denied: Reg No (${cleanReg}) mismatch for Official Email (${cleanEmail}). Please check credentials with your course teacher.`,
      };
    }
    if (byReg && byReg.length > 0) {
      return {
        role: 'UNAUTHORIZED',
        error: `Access Denied: Official Email (${cleanEmail}) mismatch for Reg No (${cleanReg}). Please check credentials with your course teacher.`,
      };
    }

    return {
      role: 'UNAUTHORIZED',
      error: `Access Denied: Official Email (${cleanEmail}) or Reg No (${cleanReg}) mismatch. Please check credentials with your course teacher.`,
    };
  }

  async function getActiveExercises() {
    const { data, error } = await supabase.from('exercises').select('*').order('exercise_id', { ascending: true });
    if (error) throw error;

    const now = Date.now();
    return (data || [])
      .filter((row) => {
        if (!row.close_time) return true;
        const close = new Date(row.close_time).getTime();
        return Number.isNaN(close) || close >= now || now - close <= 86400000 * 7;
      })
      .map((row) => ({
        id: row.exercise_id,
        title: row.title || '',
        description: row.description || '',
        aim: row.aim || '',
        algorithm: row.algorithm || '',
        openTime: row.open_time || '',
        closeTime: row.close_time || '',
        publicInput: row.public_input ?? '',
        publicOutput: row.public_output ?? '',
        privateInput: row.private_input ?? '',
        privateOutput: row.private_output ?? '',
        starterCode: row.starter_code ?? '',
        category: row.category || 'Android UI & Events',
        difficulty: row.difficulty || 'Easy',
        assessmentType: String(row.assessment_type || 'LAB').toUpperCase() === 'ESE' ? 'ESE' : 'LAB',
        section: row.section ? String(row.section).trim().toUpperCase() : 'ALL',
        batch: row.batch ? String(row.batch).trim().toUpperCase() : 'ALL',
      }));
  }

  async function saveExercise(data) {
    if (!data) return { success: false, error: 'No exercise payload provided' };
    const id = String(data.id || `EX_${Date.now()}`).trim();
    const assessmentType = String(data.assessmentType || 'LAB').trim().toUpperCase() === 'ESE' ? 'ESE' : 'LAB';

    const row = {
      exercise_id: id,
      title: String(data.title || ''),
      description: String(data.description || ''),
      open_time: String(data.openTime || ''),
      close_time: String(data.closeTime || ''),
      public_input: data.publicInput !== undefined ? String(data.publicInput) : '',
      public_output: data.publicOutput !== undefined ? String(data.publicOutput) : '',
      private_input: data.privateInput !== undefined ? String(data.privateInput) : '',
      private_output: data.privateOutput !== undefined ? String(data.privateOutput) : '',
      starter_code: data.starterCode !== undefined ? String(data.starterCode) : '',
      category: data.category || 'Android UI & Events',
      difficulty: data.difficulty || 'Easy',
      assessment_type: assessmentType,
      aim: data.aim !== undefined ? String(data.aim) : '',
      algorithm: data.algorithm !== undefined ? String(data.algorithm) : '',
      section: data.section ? String(data.section).toUpperCase().trim() : 'ALL',
      batch: data.batch ? String(data.batch).toUpperCase().trim() : 'ALL',
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('exercises').upsert(row, { onConflict: 'exercise_id' });
    if (error) throw error;
    return { success: true, message: `${assessmentType} question ${id} saved successfully in Supabase!` };
  }

  async function deleteExercise(payload) {
    const id = String((payload && (payload.id || payload.exerciseId)) || '').trim();
    if (!id) return { success: false, error: 'Exercise ID is required.' };
    const { error } = await supabase.from('exercises').delete().eq('exercise_id', id);
    if (error) throw error;
    return { success: true, message: `Deleted experiment ${id} from Supabase.` };
  }

  async function saveSubmissionAndViolations(payload) {
    if (!payload) return { success: false, error: 'No payload provided' };
    const sub = payload.submission || payload || {};
    const violations = Array.isArray(payload.violations) ? payload.violations : [];

    const officialEmail = String(sub.studentEmail || sub.email || '').trim().toLowerCase();
    const personalMail = String(sub.personalEmail || '').trim().toLowerCase();
    const regNo = String(sub.regNo || '').trim().toUpperCase();
    const stuName = String(sub.studentName || '').trim();
    const deviceId = String(sub.deviceId || '').trim();
    const assessmentType = String(sub.assessmentType || 'LAB').trim().toUpperCase() === 'ESE' ? 'ESE' : 'LAB';
    const rawStatus = String(sub.status || '').trim();
    const entryType =
      String(sub.entryType || '').trim().toUpperCase() === 'RUN' || rawStatus.toUpperCase().startsWith('RUN')
        ? 'RUN'
        : 'SUBMIT';
    const exId = String(sub.exerciseId || '').trim();

    const proxyCheck = await detectMultiStudentProxy(regNo, personalMail, deviceId);

    const { error: subErr } = await supabase.from('submissions').insert({
      timestamp: sub.timestamp || new Date().toISOString(),
      official_email: officialEmail,
      personal_email: personalMail,
      reg_no: regNo,
      student_name: stuName,
      exercise_id: exId,
      exercise_title: String(sub.exerciseTitle || ''),
      status: rawStatus || 'PENDING',
      score: Number(sub.score) || 0,
      device_id: deviceId || 'UNKNOWN',
      multi_student_flag: proxyCheck.isFlagged ? proxyCheck.message : 'CLEAR',
      source_code: String(sub.sourceCode || sub.code || ''),
      assessment_type: assessmentType,
      entry_type: entryType,
    });

    if (subErr) {
      if (subErr.code === '23505') {
        return {
          success: false,
          duplicate: true,
          error: 'Only one official submission is allowed per exercise. This program is already submitted (read-only).',
        };
      }
      throw subErr;
    }

    if (violations.length > 0) {
      const vioRows = violations.map((v) => ({
        timestamp: v.timestamp || v.time || new Date().toISOString(),
        official_email: String(v.studentEmail || officialEmail).trim().toLowerCase(),
        personal_email: String(v.personalEmail || personalMail).trim().toLowerCase(),
        reg_no: String(v.regNo || regNo).trim().toUpperCase(),
        student_name: String(v.studentName || stuName).trim(),
        exercise_id: String(v.exerciseId || exId).trim(),
        violation_type: String(v.type || 'TAB_SWITCH'),
        details: String(v.details || ''),
        severity: v.severity === 'low' || v.severity === 'high' ? v.severity : 'medium',
        device_id: String(v.deviceId || deviceId || 'UNKNOWN'),
      }));
      const { error: vioErr } = await supabase.from('violations').insert(vioRows);
      if (vioErr) throw vioErr;
    }

    return {
      success: true,
      multiStudentAlert: proxyCheck.isFlagged ? proxyCheck.message : '',
      message: 'Submission & violations recorded successfully in Supabase!',
    };
  }

  async function getSubmissions() {
    const { data, error } = await supabase.from('submissions').select('*').order('id', { ascending: false });
    if (error) throw error;
    return (data || []).map((row) => {
      const score = Number(row.score) || 0;
      const entryType =
        String(row.entry_type || '').toUpperCase() === 'RUN' ||
        String(row.status || '').toUpperCase().startsWith('RUN')
          ? 'RUN'
          : 'SUBMIT';
      return {
        id: `SUB_PG_${row.id}`,
        timestamp: String(row.timestamp || ''),
        studentEmail: String(row.official_email || ''),
        personalEmail: String(row.personal_email || ''),
        regNo: String(row.reg_no || ''),
        studentName: String(row.student_name || ''),
        exerciseId: String(row.exercise_id || ''),
        exerciseTitle: String(row.exercise_title || ''),
        status: String(row.status || 'PENDING'),
        score,
        publicPassed: score >= 50,
        privatePassed: score === 100,
        publicLog: '',
        privateLog: '',
        deviceId: String(row.device_id || ''),
        multiStudentAlert: row.multi_student_flag === 'CLEAR' ? '' : String(row.multi_student_flag || ''),
        code: String(row.source_code || ''),
        assessmentType: String(row.assessment_type || 'LAB').toUpperCase() === 'ESE' ? 'ESE' : 'LAB',
        entryType,
      };
    });
  }

  async function getViolations() {
    const { data, error } = await supabase.from('violations').select('*').order('id', { ascending: false });
    if (error) throw error;
    return (data || []).map((row) => ({
      id: `VIO_PG_${row.id}`,
      timestamp: String(row.timestamp || ''),
      studentEmail: String(row.official_email || ''),
      personalEmail: String(row.personal_email || ''),
      regNo: String(row.reg_no || ''),
      studentName: String(row.student_name || ''),
      exerciseId: String(row.exercise_id || ''),
      type: String(row.violation_type || 'TAB_SWITCH'),
      details: String(row.details || ''),
      severity: row.severity === 'low' || row.severity === 'high' ? row.severity : 'medium',
      deviceId: String(row.device_id || ''),
    }));
  }

  async function submitLabRecord(payload) {
    if (!payload) return { success: false, error: 'No payload provided' };
    const email = String(payload.studentEmail || '').trim().toLowerCase();
    const personalMail = String(payload.personalEmail || payload.loggedGmail || '').trim().toLowerCase();
    const regNo = String(payload.regNo || '').trim().toUpperCase();
    const name = String(payload.studentName || '').trim();
    const deviceId = String(payload.deviceId || 'UNKNOWN').trim();
    const violationsCount = Number(payload.antiCheatingViolationsCount) || 0;
    const assessmentType = String(payload.assessmentType || 'LAB').trim().toUpperCase() === 'ESE' ? 'ESE' : 'LAB';

    const { data: existing } = await supabase
      .from('evaluations')
      .select('status')
      .eq('reg_no', regNo)
      .eq('assessment_type', assessmentType)
      .limit(1);

    if (existing && existing.length > 0 && existing[0].status === 'EVALUATED_APPROVED') {
      return { success: true, message: 'Lab Record already evaluated and approved by faculty!' };
    }

    const proxyCheck = await detectMultiStudentProxy(regNo, personalMail, deviceId);
    const proxyFlagText = payload.multiStudentAlert || (proxyCheck.isFlagged ? proxyCheck.message : 'CLEAR');

    const { error } = await supabase.from('evaluations').upsert(
      {
        timestamp: new Date().toISOString(),
        official_email: email,
        personal_email: personalMail,
        reg_no: regNo,
        student_name: name,
        status: 'PENDING_EVALUATION',
        violations_count: violationsCount,
        device_id: deviceId,
        multi_student_flag: proxyFlagText,
        faculty_remarks: 'Submitted by student. Awaiting faculty rubric assessment.',
        evaluated_by: '',
        assessment_type: assessmentType,
        rubric_details: {},
      },
      { onConflict: 'reg_no,assessment_type' }
    );
    if (error) throw error;
    return { success: true, message: 'Lab Record submitted to faculty for rubric evaluation!' };
  }

  async function saveEvaluation(payload) {
    if (!payload) return { success: false, error: 'No payload provided' };
    const email = String(payload.studentEmail || '').trim().toLowerCase();
    const personalMail = String(payload.personalEmail || payload.loggedGmail || '').trim().toLowerCase();
    const regNo = String(payload.regNo || '').trim().toUpperCase();
    const name = String(payload.studentName || '').trim();
    const deviceId = String(payload.deviceId || 'UNKNOWN').trim();
    const assessmentType = String(payload.assessmentType || 'LAB').trim().toUpperCase() === 'ESE' ? 'ESE' : 'LAB';
    const rubrics = payload.rubrics || payload.rubric || {};
    const dynamicScores = payload.dynamicScores || {};
    const maxTotalMarks =
      payload.maxTotalMarks !== undefined ? Number(payload.maxTotalMarks) : assessmentType === 'ESE' ? 50 : 10;

    let dynamicSum = 0;
    for (const k of Object.keys(dynamicScores)) {
      dynamicSum += Number(dynamicScores[k]) || 0;
    }

    const concept = Number(rubrics.conceptImplemented ?? dynamicScores.conceptImplemented ?? 0) || 0;
    const naming = Number(rubrics.namingConventions ?? dynamicScores.namingConventions ?? 0) || 0;
    const doc = Number(rubrics.documentation ?? dynamicScores.documentation ?? 0) || 0;
    const output = Number(rubrics.output ?? dynamicScores.output ?? 0) || 0;
    const total =
      rubrics.total !== undefined
        ? Number(rubrics.total) || 0
        : rubrics.totalMarks !== undefined
        ? Number(rubrics.totalMarks) || 0
        : Number(dynamicSum.toFixed(1));

    const proxyCheck = await detectMultiStudentProxy(regNo, personalMail, deviceId);
    const proxyFlagText = payload.multiStudentAlert || (proxyCheck.isFlagged ? proxyCheck.message : 'CLEAR');
    const targetStatus =
      payload.status === 'PENDING_EVALUATION' || payload.isVerifiedAndApproved === false
        ? 'PENDING_EVALUATION'
        : 'EVALUATED_APPROVED';

    const { error } = await supabase.from('evaluations').upsert(
      {
        timestamp: new Date().toISOString(),
        official_email: email,
        personal_email: personalMail,
        reg_no: regNo,
        student_name: name,
        status: targetStatus,
        concept_marks: concept,
        naming_marks: naming,
        documentation_marks: doc,
        output_marks: output,
        total_marks: total,
        violations_count: Number(payload.antiCheatingViolationsCount) || 0,
        device_id: deviceId,
        multi_student_flag: proxyFlagText,
        faculty_remarks: String(payload.facultyRemarks || 'Verified and approved.'),
        evaluated_by: String(payload.evaluatedBy || 'Faculty Admin'),
        assessment_type: assessmentType,
        rubric_details: { assessmentType, maxTotalMarks, dynamicScores },
      },
      { onConflict: 'reg_no,assessment_type' }
    );

    if (error) throw error;
    return { success: true, message: `${assessmentType} evaluation saved and approved in Supabase!` };
  }

  async function getEvaluations() {
    const { data, error } = await supabase.from('evaluations').select('*').order('id', { ascending: false });
    if (error) throw error;
    return (data || []).map((row) => {
      const assessmentType = String(row.assessment_type || 'LAB').toUpperCase() === 'ESE' ? 'ESE' : 'LAB';
      const concept = Number(row.concept_marks) || 0;
      const naming = Number(row.naming_marks) || 0;
      const documentation = Number(row.documentation_marks) || 0;
      const output = Number(row.output_marks) || 0;
      const total = Number(row.total_marks) || concept + naming + documentation + output;
      const details = row.rubric_details || {};
      let dynamicScores = details.dynamicScores;
      const maxTotalMarks = Number(details.maxTotalMarks) || (assessmentType === 'ESE' ? 50 : 10);

      if (!dynamicScores && assessmentType === 'LAB' && row.status === 'EVALUATED_APPROVED') {
        dynamicScores = {
          conceptImplemented: concept,
          namingConventions: naming,
          documentation,
          output,
        };
      }

      return {
        id: `EVAL_PG_${row.id}`,
        timestamp: String(row.timestamp || ''),
        assessmentType,
        studentEmail: String(row.official_email || ''),
        personalEmail: String(row.personal_email || ''),
        regNo: String(row.reg_no || ''),
        studentName: String(row.student_name || ''),
        status: String(row.status || 'PENDING_EVALUATION'),
        rubrics: {
          conceptImplemented: concept,
          namingConventions: naming,
          documentation,
          output,
          total,
        },
        dynamicScores,
        maxTotalMarks,
        antiCheatingViolationsCount: Number(row.violations_count) || 0,
        deviceId: String(row.device_id || ''),
        multiStudentAlert: row.multi_student_flag === 'CLEAR' ? '' : String(row.multi_student_flag || ''),
        facultyRemarks: String(row.faculty_remarks || ''),
        evaluatedBy: String(row.evaluated_by || ''),
        isVerifiedAndApproved: row.status === 'EVALUATED_APPROVED',
      };
    });
  }

  async function getLoginAudit() {
    const { data, error } = await supabase.from('login_audit').select('*').order('id', { ascending: false });
    if (error) throw error;
    return (data || []).map((row) => ({
      id: `LOGIN_PG_${row.id}`,
      timestamp: String(row.timestamp || ''),
      officialEmail: String(row.official_email || ''),
      regNo: String(row.reg_no || ''),
      studentName: String(row.student_name || ''),
      personalEmail: String(row.personal_email || ''),
      deviceId: String(row.device_id || ''),
      otherRegNos: String(row.other_reg_nos || ''),
      status: String(row.status || 'CLEAR'),
    }));
  }

  async function getStudents() {
    const { data, error } = await supabase.from('students').select('*').order('reg_no', { ascending: true });
    if (error) throw error;
    return (data || []).map((row) => ({
      email: String(row.email || '').toLowerCase(),
      regNo: String(row.reg_no || '').toUpperCase(),
      name: String(row.name || ''),
      department: String(row.department || 'Department of Computer Applications'),
      section: String(row.section || 'A').toUpperCase(),
      batch: String(row.batch || 'A').toUpperCase(),
    }));
  }

  async function addStudent(payload) {
    if (!payload) return { success: false, error: 'No student payload provided' };
    const email = String(payload.email || '').trim().toLowerCase();
    const regNo = String(payload.regNo || '').trim().toUpperCase();
    if (!email || !regNo) return { success: false, error: 'Email and RegNo are required' };

    const { error } = await supabase.from('students').upsert(
      {
        email,
        reg_no: regNo,
        name: String(payload.name || '').trim(),
        department: String(payload.department || 'Department of Computer Applications').trim(),
        section: String(payload.section || 'A').trim().toUpperCase(),
        batch: String(payload.batch || 'A').trim().toUpperCase(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'reg_no' }
    );
    if (error) throw error;
    return { success: true, message: `Student ${regNo} saved in Supabase!` };
  }

  async function getFaculty() {
    const { data, error } = await supabase.from('faculty').select('*').order('name', { ascending: true });
    if (error) throw error;
    return (data || []).map((row) => ({
      email: String(row.email || '').toLowerCase(),
      name: String(row.name || ''),
      department: String(row.department || 'Department of Computer Applications'),
      section: String(row.section || 'ALL').toUpperCase(),
      batch: String(row.batch || 'ALL').toUpperCase(),
    }));
  }

  async function saveFaculty(payload) {
    if (!payload) return { success: false, error: 'No course handler payload provided.' };
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    const cleanName = String(payload.name || '').trim();
    const cleanDept = String(payload.department || 'Department of Computer Applications').trim();
    const cleanSection = String(payload.section || 'ALL').trim().toUpperCase();
    const cleanBatch = String(payload.batch || 'ALL').trim().toUpperCase();
    const originalEmail = String(payload.originalEmail || '').trim().toLowerCase();

    if (!cleanEmail || !cleanName || !cleanDept) {
      return { success: false, error: 'Email, Name, and Department are all required.' };
    }

    if (originalEmail && originalEmail !== cleanEmail) {
      await supabase.from('faculty').delete().eq('email', originalEmail);
    }

    const { error } = await supabase.from('faculty').upsert(
      {
        email: cleanEmail,
        name: cleanName,
        department: cleanDept,
        section: cleanSection,
        batch: cleanBatch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'email' }
    );
    if (error) throw error;
    return { success: true, message: `Saved course teacher "${cleanName}" in Supabase!` };
  }

  async function deleteFaculty(payload) {
    if (!payload) return { success: false, error: 'No faculty payload provided.' };
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Faculty email is required to delete.' };
    }
    const { data, error } = await supabase
      .from('faculty')
      .delete()
      .eq('email', cleanEmail)
      .select('email, name');
    if (error) throw error;
    if (!data || data.length === 0) {
      return { success: false, error: `Faculty "${cleanEmail}" was not found in the database.` };
    }
    const removedName = data[0].name || cleanEmail;
    return {
      success: true,
      email: cleanEmail,
      message: `Deleted course teacher "${removedName}" from database.`,
    };
  }

  async function getExamConfig() {
    const { data, error } = await supabase.from('exam_config').select('*');
    if (error) throw error;
    let eseEnabled = false;
    let eseTitle = 'End Semester Practical Examination';
    let updatedBy = '';
    let updatedAt = '';

    for (const row of data || []) {
      if (row.config_key === 'ESE_MODE') {
        eseEnabled = String(row.config_value || '').toUpperCase() === 'TRUE';
        updatedBy = String(row.updated_by || '');
        updatedAt = String(row.updated_at || '');
      } else if (row.config_key === 'ESE_TITLE' && row.config_value) {
        eseTitle = String(row.config_value);
      }
    }
    return { eseEnabled, eseTitle, updatedBy, updatedAt };
  }

  async function saveExamConfig(payload) {
    const p = payload || {};
    const eseEnabledStr = p.eseEnabled ? 'TRUE' : 'FALSE';
    const eseTitle = String(p.eseTitle || 'End Semester Practical Examination').trim();
    const updatedBy = String(p.updatedBy || 'Faculty Admin').trim();
    const nowStr = new Date().toISOString();

    const { error } = await supabase.from('exam_config').upsert(
      [
        { config_key: 'ESE_MODE', config_value: eseEnabledStr, updated_by: updatedBy, updated_at: nowStr },
        { config_key: 'ESE_TITLE', config_value: eseTitle, updated_by: updatedBy, updated_at: nowStr },
      ],
      { onConflict: 'config_key' }
    );
    if (error) throw error;
    return {
      success: true,
      eseEnabled: Boolean(p.eseEnabled),
      eseTitle,
      message: p.eseEnabled
        ? 'ESE Practical Mode ENABLED. Students now view ESE questions.'
        : 'ESE Practical Mode DISABLED. Students now view regular Lab Exercises.',
    };
  }

  async function getRubricTemplates() {
    const { data, error } = await supabase.from('rubric_templates').select('*').order('display_order', { ascending: true });
    if (error) throw error;
    const LAB = [];
    const ESE = [];
    for (const r of data || []) {
      const item = {
        id: String(r.criterion_id),
        label: String(r.label),
        description: String(r.description || ''),
        maxMarks: Number(r.max_marks) || 0,
        autoRule: String(r.auto_rule || 'MANUAL'),
      };
      if (String(r.assessment_type).toUpperCase() === 'ESE') ESE.push(item);
      else LAB.push(item);
    }
    return { LAB, ESE };
  }

  async function saveRubricTemplates(payload) {
    const p = payload || {};
    const labList = Array.isArray(p.LAB) ? p.LAB : [];
    const eseList = Array.isArray(p.ESE) ? p.ESE : [];

    await supabase.from('rubric_templates').delete().neq('id', 0);

    const rows = [
      ...labList.map((c, i) => ({
        assessment_type: 'LAB',
        criterion_id: String(c.id || `lab_${i + 1}`),
        label: String(c.label || 'Criterion'),
        description: String(c.description || ''),
        max_marks: Number(c.maxMarks) || 0,
        auto_rule: String(c.autoRule || 'MANUAL'),
        display_order: i + 1,
      })),
      ...eseList.map((c, i) => ({
        assessment_type: 'ESE',
        criterion_id: String(c.id || `ese_${i + 1}`),
        label: String(c.label || 'Criterion'),
        description: String(c.description || ''),
        max_marks: Number(c.maxMarks) || 0,
        auto_rule: String(c.autoRule || 'MANUAL'),
        display_order: i + 1,
      })),
    ];

    if (rows.length > 0) {
      const { error } = await supabase.from('rubric_templates').insert(rows);
      if (error) throw error;
    }
    return { success: true, message: 'LAB and ESE rubric criteria saved in Supabase!' };
  }

  async function saveDraft(payload) {
    if (!payload) return { success: false, error: 'No draft payload provided' };
    const email = String(payload.studentEmail || '').trim().toLowerCase();
    const regNo = String(payload.regNo || '').trim().toUpperCase();
    const exerciseId = String(payload.exerciseId || '').trim();
    const code = String(payload.code !== undefined ? payload.code : '');
    const studentKey = (regNo || email).toUpperCase();
    if (!studentKey || !exerciseId) {
      return { success: false, error: 'Student RegNo/Email and Exercise ID are required.' };
    }

    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('drafts').upsert(
      {
        updated_at: nowIso,
        student_key: studentKey,
        official_email: email,
        reg_no: regNo,
        exercise_id: exerciseId,
        draft_code: code,
      },
      { onConflict: 'student_key,exercise_id' }
    );
    if (error) throw error;
    return { success: true, updatedAt: nowIso, message: 'Draft saved to Supabase!' };
  }

  async function deleteDraft(payload) {
    if (!payload) return { success: false, error: 'No draft payload provided' };
    const email = String(payload.studentEmail || '').trim().toLowerCase();
    const regNo = String(payload.regNo || '').trim().toUpperCase();
    const exerciseId = String(payload.exerciseId || '').trim();
    const studentKey = (regNo || email).toUpperCase();
    if (!studentKey || !exerciseId) {
      return { success: false, error: 'Student RegNo/Email and Exercise ID are required.' };
    }

    const { error } = await supabase
      .from('drafts')
      .delete()
      .eq('student_key', studentKey)
      .eq('exercise_id', exerciseId);
    if (error) throw error;
    return { success: true, message: 'Draft cleared from Supabase.' };
  }

  async function getDrafts(regNo, email) {
    const cleanReg = String(regNo || '').trim().toUpperCase();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanReg && !cleanEmail) return [];

    const queries = [];
    if (cleanReg) {
      queries.push(
        supabase.from('drafts').select('*').eq('reg_no', cleanReg),
        supabase.from('drafts').select('*').eq('student_key', cleanReg)
      );
    }
    if (cleanEmail) {
      queries.push(
        supabase.from('drafts').select('*').eq('official_email', cleanEmail),
        supabase.from('drafts').select('*').eq('student_key', cleanEmail.toUpperCase())
      );
    }

    const results = await Promise.all(queries);
    const byExercise = new Map();
    for (const res of results) {
      if (res.error) throw res.error;
      for (const row of res.data || []) {
        const exId = String(row.exercise_id || '').trim();
        if (!exId) continue;
        byExercise.set(exId, {
          updatedAt: String(row.updated_at || ''),
          exerciseId: exId,
          code: String(row.draft_code || ''),
        });
      }
    }

    return Array.from(byExercise.values());
  }

  async function coordinatorLogin(payload) {
    const p = payload || {};
    const username = String(p.username || '').trim().toLowerCase();
    const password = String(p.password || '');
    if (!username || !password) {
      return { success: false, error: 'Username and password are required.' };
    }

    const { data, error } = await supabase
      .from('coordinator_auth')
      .select('*')
      .eq('username', username)
      .limit(1);
    if (error) throw error;

    const row = data && data[0];
    if (!row || sha256(password) !== String(row.password_hash || '').trim()) {
      return { success: false, error: 'Access Denied: Invalid Coordinator username or password.' };
    }

    const storedEmail = String(row.official_email || '').trim().toLowerCase();
    return {
      success: true,
      role: 'COORDINATOR',
      username: row.username,
      email: storedEmail || `${row.username}@hindustanuniv.ac.in`,
      officialEmail: storedEmail,
      name: 'Course Coordinator',
      department: 'Course Administration',
      mustChangePassword: Boolean(row.must_change_password),
      verifiedViaSheet: true,
    };
  }

  async function coordinatorChangePassword(payload) {
    const p = payload || {};
    const currentPassword = String(p.currentPassword || '');
    const newPassword = String(p.newPassword || '');
    const officialEmail = String(p.officialEmail || '').trim().toLowerCase();

    if (!currentPassword || !newPassword) {
      return { success: false, error: 'Current password and new password are required.' };
    }
    if (newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.' };
    }

    const { data } = await supabase.from('coordinator_auth').select('*').eq('username', 'coordinator').limit(1);
    const row = data && data[0];
    if (!row || sha256(currentPassword) !== String(row.password_hash || '').trim()) {
      return { success: false, error: 'Current password is incorrect.' };
    }

    const updatedEmail = officialEmail || String(row.official_email || '').trim().toLowerCase();
    const { error } = await supabase
      .from('coordinator_auth')
      .update({
        password_hash: sha256(newPassword),
        official_email: updatedEmail,
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq('username', 'coordinator');
    if (error) throw error;

    return {
      success: true,
      officialEmail: updatedEmail,
      message: 'Coordinator password updated successfully in Supabase!',
    };
  }

  async function coordinatorSendOtp(payload) {
    const p = payload || {};
    const cleanEmail = String(p.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, error: 'Please enter a valid official email address.' };
    }

    const { data } = await supabase.from('coordinator_auth').select('*').eq('username', 'coordinator').limit(1);
    const row = data && data[0];
    const storedEmail = String(row?.official_email || '').trim().toLowerCase();
    if (storedEmail && cleanEmail !== storedEmail) {
      return {
        success: false,
        error: 'Access Denied: Entered email does not match the registered Coordinator Official Email.',
      };
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiry = Date.now() + 10 * 60 * 1000;

    await supabase
      .from('coordinator_auth')
      .update({
        official_email: cleanEmail,
        otp_code: otp,
        otp_expiry: expiry,
        updated_at: new Date().toISOString(),
      })
      .eq('username', 'coordinator');

    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    const fromEmail = (process.env.OTP_FROM_EMAIL || 'MobileLabPro <onboarding@resend.dev>').trim();

    if (!resendKey) {
      return {
        success: false,
        error: 'OTP email provider (RESEND_API_KEY) is not configured on the runner. Update password via Coordinator Settings or add RESEND_API_KEY to Kubernetes Secrets.',
      };
    }

    const emailResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [cleanEmail],
        subject: 'MobileLabPro - Course Coordinator Password Reset OTP',
        text: `Your One-Time Password (OTP) is: ${otp}\n\nValid for 10 minutes.`,
      }),
    });

    if (!emailResp.ok) {
      const errBody = await emailResp.text();
      return { success: false, error: `Failed to send OTP email: ${errBody}` };
    }

    return {
      success: true,
      message: `A 6-digit OTP has been sent to ${cleanEmail}. Please check your inbox.`,
    };
  }

  async function coordinatorVerifyOtp(payload) {
    const p = payload || {};
    const cleanEmail = String(p.email || '').trim().toLowerCase();
    const cleanOtp = String(p.otp || '').trim();
    if (!cleanEmail || !cleanOtp) {
      return { success: false, error: 'Official email and 6-digit OTP are required.' };
    }

    const { data } = await supabase.from('coordinator_auth').select('*').eq('username', 'coordinator').limit(1);
    const row = data && data[0];
    const storedEmail = String(row?.official_email || '').trim().toLowerCase();
    const storedOtp = String(row?.otp_code || '').trim();
    const storedExpiry = Number(row?.otp_expiry || 0);

    if (!storedOtp || (storedEmail && cleanEmail !== storedEmail)) {
      return { success: false, error: 'Invalid OTP request. Please request a new OTP.' };
    }
    if (Date.now() > storedExpiry) {
      return { success: false, error: 'OTP has expired. Please request a new OTP.' };
    }
    if (cleanOtp !== storedOtp) {
      return { success: false, error: 'Invalid OTP code. Please verify and try again.' };
    }
    return { success: true, message: 'OTP verified successfully. Enter your new password below.' };
  }

  async function coordinatorResetPassword(payload) {
    const p = payload || {};
    const cleanEmail = String(p.email || '').trim().toLowerCase();
    const cleanOtp = String(p.otp || '').trim();
    const newPassword = String(p.newPassword || '');
    if (!cleanEmail || !cleanOtp || !newPassword) {
      return { success: false, error: 'Email, OTP, and new password are required.' };
    }
    if (newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.' };
    }

    const verified = await coordinatorVerifyOtp({ email: cleanEmail, otp: cleanOtp });
    if (!verified.success) return verified;

    const { error } = await supabase
      .from('coordinator_auth')
      .update({
        password_hash: sha256(newPassword),
        must_change_password: false,
        otp_code: '',
        otp_expiry: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('username', 'coordinator');
    if (error) throw error;
    return { success: true, message: 'Password reset successfully! You can now sign in with your new password.' };
  }

  async function dispatchAction(action, payload, query = {}) {
    switch (action) {
      case 'getActiveExercises':
        return getActiveExercises();
      case 'getSubmissions':
        return getSubmissions();
      case 'getViolations':
        return getViolations();
      case 'getStudents':
        return getStudents();
      case 'getFaculty':
        return getFaculty();
      case 'getEvaluations':
        return getEvaluations();
      case 'getLoginAudit':
        return getLoginAudit();
      case 'getExamConfig':
        return getExamConfig();
      case 'getRubricTemplates':
        return getRubricTemplates();
      case 'getDrafts':
        return getDrafts(query.regNo || payload?.regNo, query.email || payload?.email);
      case 'saveDraft':
        return saveDraft(payload);
      case 'deleteDraft':
        return deleteDraft(payload);
      case 'saveExercise':
        return saveExercise(payload);
      case 'deleteExercise':
        return deleteExercise(payload);
      case 'saveExamConfig':
        return saveExamConfig(payload);
      case 'saveRubricTemplates':
        return saveRubricTemplates(payload);
      case 'addStudent':
        return addStudent(payload);
      case 'saveFaculty':
        return saveFaculty(payload);
      case 'deleteFaculty':
        return deleteFaculty(payload);
      case 'submit':
        return saveSubmissionAndViolations(payload);
      case 'submitLabRecord':
        return submitLabRecord(payload);
      case 'saveEvaluation':
        return saveEvaluation(payload);
      case 'coordinatorLogin':
        return coordinatorLogin(payload);
      case 'coordinatorChangePassword':
        return coordinatorChangePassword(payload);
      case 'coordinatorSendOtp':
        return coordinatorSendOtp(payload);
      case 'coordinatorVerifyOtp':
        return coordinatorVerifyOtp(payload);
      case 'coordinatorResetPassword':
        return coordinatorResetPassword(payload);
      case 'login':
        return loginUserManual({
          email: query.email || payload?.email,
          regNo: query.regNo || payload?.regNo,
          personalEmail: query.personalEmail || payload?.personalEmail,
          deviceId: query.deviceId || payload?.deviceId,
          portalRole: query.portalRole || payload?.portalRole,
        });
      case 'setup': {
        const { error: pingErr } = await supabase.from('coordinator_auth').select('username').limit(1);
        if (pingErr) throw pingErr;
        return { success: true, message: 'Supabase PostgreSQL API is connected and schema is ready.' };
      }
      default:
        return { success: false, error: `Unknown action: ${action}` };
    }
  }

  router.get('/', async (req, res) => {
    try {
      const action = String(req.query.action || '').trim();
      if (!action) {
        return res.json({ status: 'online', database: 'Supabase PostgreSQL' });
      }
      let payload = req.query.payload;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          payload = {};
        }
      }
      const result = await dispatchAction(action, payload || req.query, req.query);
      return res.json(result);
    } catch (err) {
      console.error('GET /api/db error:', formatDbError(err, 'Database query failed'), err);
      return res.status(500).json({
        success: false,
        error: 'Unable to reach the database right now. Please try again later.',
      });
    }
  });

  router.post('/', async (req, res) => {
    try {
      const body = req.body || {};
      const action = String(body.action || req.query.action || '').trim();
      const payload = body.payload !== undefined ? body.payload : body;
      const result = await dispatchAction(action, payload, body);
      return res.json(result);
    } catch (err) {
      console.error('POST /api/db error:', formatDbError(err, 'Database write failed'), err);
      return res.status(500).json({
        success: false,
        error: 'Unable to process the request right now. Please try again later.',
      });
    }
  });

  return router;
}

module.exports = { createDbRouter };
