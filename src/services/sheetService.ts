import {
  AssessmentType,
  DEFAULT_RUBRIC_CONFIG,
  DynamicRubricConfig,
  ExamModeConfig,
  Exercise,
  FacultyRecord,
  RubricAutoRule,
  RubricCriterion,
  StudentRecord,
  Submission,
  User,
  Violation,
  StudentLabRecordSubmission,
  LoginAuditRecord,
} from '../types';

/**
 * Service to communicate with Google Apps Script Web App (Code.gs)
 * Configured via environment variables (.env) or localStorage
 */
export class SheetService {
  private static apiSecret: string = (
    ((import.meta as any).env?.VITE_API_SECRET as string | undefined) || 'MY_SECURE_LAB_KEY_123'
  ).trim();

  static setApiSecret(secret: string) {
    if (secret && secret.trim()) {
      SheetService.apiSecret = secret.trim();
    }
  }

  private static isNodeDbApi(url: string): boolean {
    return /\/api\/db(?:[/?]|$)/i.test(url || '');
  }

  private static getFetchHeaders(url: string, isPost: boolean): Record<string, string> {
    if (SheetService.isNodeDbApi(url)) {
      return {
        ...(isPost ? { 'Content-Type': 'application/json' } : {}),
        'x-api-key': SheetService.apiSecret,
      };
    }
    return isPost ? { 'Content-Type': 'text/plain;charset=utf-8' } : {};
  }

  private static formatAppsScriptError(rawError: string): string {
    const msg = String(rawError || '').trim();
    if (msg.toLowerCase().includes('permission to access the requested document')) {
      return `${msg} — Fix in Google Apps Script: Deploy > Manage deployments > Edit > Version: "New version" > set "Execute as: Me" (not "User accessing the web app") and "Who has access: Anyone" using the Google account that owns the Sheet.`;
    }
    return msg;
  }

  /**
   * Fetch active exercises from Google Sheets / Supabase Node API
   */
  static async fetchActiveExercises(sheetUrl: string): Promise<Exercise[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getActiveExercises&t=${Date.now()}`;
        const response = await fetch(url, {
          cache: 'no-store',
          headers: SheetService.getFetchHeaders(sheetUrl, false),
        });
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data)) {
            return data.map((item: any, idx: number) => ({
              id: item.id || `EX_${idx + 1}`,
              title: item.title || `Exercise ${idx + 1}`,
              description: item.description || '',
              aim: item.aim ? String(item.aim) : undefined,
              algorithm: item.algorithm ? String(item.algorithm) : undefined,
              category: item.category || 'Android UI & Events',
              difficulty: (item.difficulty as 'Easy' | 'Medium' | 'Hard') || 'Easy',
              section: item.section ? String(item.section) : 'ALL',
              batch: item.batch ? String(item.batch) : 'ALL',
              openTime: item.openTime || new Date(Date.now() - 3600000).toISOString(),
              closeTime: item.closeTime || new Date(Date.now() + 3600000 * 24 * 30).toISOString(),
              publicInput: item.publicInput !== undefined ? String(item.publicInput) : '',
              publicOutput: item.publicOutput !== undefined ? String(item.publicOutput) : '',
              privateInput: item.privateInput !== undefined ? String(item.privateInput) : '',
              privateOutput: item.privateOutput !== undefined ? String(item.privateOutput) : '',
              starterCode: item.starterCode || item.starter_code || item.starter || '',
              assessmentType: (String(item.assessmentType || 'LAB').trim().toUpperCase() === 'ESE'
                ? 'ESE'
                : 'LAB') as AssessmentType,
            }));
          }
        }
      } catch (err) {
        if (attempt === 2) {
          console.warn('Failed to fetch active exercises from Google Sheets:', err);
        }
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }
    return null;
  }

  /**
   * Helper login wrapper for AuthModal
   */
  static async login(
    email: string,
    regNo: string,
    sheetUrl: string,
    personalEmail?: string,
    deviceId?: string,
    portalRole?: 'FACULTY' | 'STUDENT'
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    return SheetService.verifyLogin(sheetUrl, email, regNo, personalEmail, deviceId, portalRole);
  }

  /**
   * Verify login strictly against Faculty and Students tabs in Google Sheets,
   * recording Student Personal Mail ID & Device ID in LoginAudit.
   */
  static async verifyLogin(
    sheetUrl: string,
    email: string,
    regNo?: string,
    personalEmail?: string,
    deviceId?: string,
    portalRole?: 'FACULTY' | 'STUDENT'
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, error: 'Database URL is not configured.' };
    }
    try {
      const params = new URLSearchParams({
        action: 'login',
        email: email.trim().toLowerCase(),
        regNo: (regNo || '').trim().toUpperCase(),
        personalEmail: (personalEmail || '').trim().toLowerCase(),
        deviceId: (deviceId || '').trim(),
        portalRole: portalRole || '',
      });
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}${params.toString()}&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (!response.ok) {
        let serverError = '';
        try {
          const errJson = await response.json();
          if (errJson && errJson.error) serverError = String(errJson.error);
        } catch {
          // Ignore non-JSON error body
        }
        return {
          success: false,
          error:
            serverError ||
            (SheetService.isNodeDbApi(sheetUrl)
              ? `Database API returned HTTP ${response.status}. Check backend service and API key settings.`
              : `Database endpoint returned HTTP ${response.status}. Verify Web App deployment permissions.`),
        };
      }
      const rawText = await response.text();
      let data: any;
      try {
        data = JSON.parse(rawText);
      } catch {
        return {
          success: false,
          error: SheetService.isNodeDbApi(sheetUrl)
            ? 'Database API returned an unexpected non-JSON response. Check backend service status.'
            : 'Database endpoint returned HTML instead of JSON. Verify deployment permissions.',
        };
      }
      const cleanInputEmail = email.trim().toLowerCase();
      const cleanInputReg = (regNo || '').trim().toUpperCase();

      if (data.role && data.role !== 'UNAUTHORIZED') {
        if (portalRole === 'FACULTY' && data.role !== 'FACULTY') {
          return {
            success: false,
            error: `Access Denied: Official Email (${cleanInputEmail}) is not authorized in the Faculty directory. Please contact the coordinator.`,
          };
        }
        if (portalRole === 'STUDENT' && data.role !== 'STUDENT') {
          return {
            success: false,
            error: `Access Denied: Official Email (${cleanInputEmail}) or Reg No (${cleanInputReg}) mismatch. Please check credentials with your course teacher.`,
          };
        }
        return {
          success: true,
          user: {
            role: data.role,
            email: data.email,
            personalEmail: data.personalEmail || personalEmail?.trim().toLowerCase(),
            deviceId: data.deviceId || deviceId,
            multiStudentAlert: data.multiStudentAlert || '',
            name: data.name,
            regNo: data.regNo,
            department: data.department,
            section: data.section || (data.role === 'FACULTY' ? 'ALL' : 'A'),
            batch: data.batch || (data.role === 'FACULTY' ? 'ALL' : 'A'),
            verifiedViaSheet: true,
          },
        };
      }

      const rawError = SheetService.formatAppsScriptError(String(data.error || ''));
      if (portalRole === 'FACULTY') {
        const facultyError =
          rawError && !rawError.includes('Students sheet') && !rawError.includes('Reg No')
            ? rawError
            : `Access Denied: Official Email (${cleanInputEmail}) is not authorized in the Faculty directory. Please contact the coordinator.`;
        return { success: false, error: facultyError };
      }

      const studentError =
        rawError && !rawError.includes('in the Students sheet')
          ? rawError
          : `Access Denied: Official Email (${cleanInputEmail}) or Reg No (${cleanInputReg}) mismatch. Please check credentials with your course teacher.`;
      return { success: false, error: studentError };
    } catch (err: any) {
      return { success: false, error: `Connection to database failed: ${err.message}` };
    }
  }

  /**
   * Post a new exercise to the Exercises store (with GET fallback if needed)
   */
  static async saveExercise(sheetUrl: string, exercise: Exercise): Promise<{ success: boolean; message?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, message: 'Database URL is not configured' };
    }

    const payload = {
      id: exercise.id,
      title: exercise.title,
      description: exercise.description,
      aim: exercise.aim || '',
      algorithm: exercise.algorithm || '',
      category: exercise.category || 'Android UI & Events',
      difficulty: exercise.difficulty || 'Easy',
      section: exercise.section || 'ALL',
      batch: exercise.batch || 'ALL',
      openTime: exercise.openTime,
      closeTime: exercise.closeTime,
      publicInput: exercise.publicInput !== undefined ? String(exercise.publicInput) : '',
      publicOutput: exercise.publicOutput !== undefined ? String(exercise.publicOutput) : '',
      privateInput: exercise.privateInput !== undefined ? String(exercise.privateInput) : '',
      privateOutput: exercise.privateOutput !== undefined ? String(exercise.privateOutput) : '',
      starterCode: exercise.starterCode || '',
      assessmentType: exercise.assessmentType || 'LAB',
    };

    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({
          action: 'saveExercise',
          payload,
        }),
      });

      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, message: data.message };
        }
      }
    } catch (err) {
      console.warn('POST saveExercise network warning, trying GET fallback:', err);
    }

    try {
      const encodedPayload = encodeURIComponent(JSON.stringify(payload));
      const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=saveExercise&payload=${encodedPayload}&t=${Date.now()}`;
      const response = await fetch(getUrl, {
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, message: data.message };
        }
      }
    } catch (fallbackErr) {
      console.warn('GET fallback saveExercise failed:', fallbackErr);
    }

    return { success: false, message: 'Could not connect to database API. Check backend service status.' };
  }

  /**
   * Faculty: Delete an exercise from the database
   */
  static async deleteExercise(
    sheetUrl: string,
    exerciseId: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, message: 'Database URL is not configured' };
    }
    return SheetService.callAppsScriptAction(sheetUrl, 'deleteExercise', { id: exerciseId });
  }

  /**
   * Save submission and batch sync proctoring violations to Submissions and Violations tabs
   */
  static async saveSubmission(
    sheetUrl: string,
    submission: Submission,
    violations: Violation[]
  ): Promise<boolean> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return false;
    const payload = {
      submission: {
        timestamp: submission.timestamp || new Date().toISOString(),
        studentEmail: submission.studentEmail,
        personalEmail: submission.personalEmail || '',
        deviceId: submission.deviceId || '',
        regNo: submission.regNo,
        studentName: submission.studentName || '',
        exerciseId: submission.exerciseId,
        exerciseTitle: submission.exerciseTitle || '',
        assessmentType: submission.assessmentType || 'LAB',
        entryType:
          submission.entryType ||
          (String(submission.status || '').toUpperCase().startsWith('RUN') ? 'RUN' : 'SUBMIT'),
        status: submission.status,
        score: submission.score,
        sourceCode: submission.code,
      },
      violations: violations.map((v) => ({
        timestamp: v.timestamp,
        studentEmail: v.studentEmail || submission.studentEmail,
        personalEmail: v.personalEmail || submission.personalEmail || '',
        deviceId: v.deviceId || submission.deviceId || '',
        regNo: v.regNo || submission.regNo,
        studentName: v.studentName || submission.studentName || '',
        exerciseId: v.exerciseId || submission.exerciseId,
        type: v.type,
        details: v.details,
        severity: v.severity,
      })),
    };

    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({
          action: 'submit',
          payload,
        }),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        return data ? Boolean(data.success !== false) : true;
      }
    } catch (err) {
      console.warn('POST saveSubmission failed, trying GET fallback:', err);
    }

    if (SheetService.isNodeDbApi(sheetUrl)) {
      return false;
    }

    try {
      const compactPayload = {
        ...payload,
        submission: {
          ...payload.submission,
          sourceCode: (payload.submission.sourceCode || '').slice(0, 1200),
        },
      };
      const encoded = encodeURIComponent(JSON.stringify(compactPayload));
      const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=submit&payload=${encoded}&t=${Date.now()}`;
      const res = await fetch(getUrl);
      if (res.ok) return true;
    } catch (getErr) {
      console.warn('Failed to sync submission to Google Sheet:', getErr);
    }
    return false;
  }

  /**
   * Student: Submit full Lab Record to Google Sheet for Faculty Rubric Evaluation
   */
  static async submitLabRecord(
    sheetUrl: string,
    record: StudentLabRecordSubmission
  ): Promise<{ success: boolean; message?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, message: 'Database URL not configured' };
    }

    const payload = {
      id: record.id,
      studentEmail: record.studentEmail,
      personalEmail: record.personalEmail || record.loggedGmail || '',
      deviceId: record.deviceId || '',
      multiStudentAlert: record.multiStudentAlert || '',
      regNo: record.regNo,
      studentName: record.studentName,
      completedExercisesCount: record.completedExercisesCount,
      totalExercisesCount: record.totalExercisesCount,
      antiCheatingViolationsCount: record.antiCheatingViolationsCount,
      assessmentType: record.assessmentType || 'LAB',
      timestamp: record.timestamp || new Date().toISOString(),
    };

    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({ action: 'submitLabRecord', payload }),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, message: data.message };
        }
      }
    } catch (err) {
      console.warn('POST submitLabRecord failed, trying GET fallback:', err);
    }

    try {
      const encoded = encodeURIComponent(JSON.stringify(payload));
      const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=submitLabRecord&payload=${encoded}&t=${Date.now()}`;
      const response = await fetch(getUrl, {
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, message: data.message };
        }
      }
    } catch (getErr) {
      console.warn('GET fallback submitLabRecord failed:', getErr);
    }

    return { success: false, message: 'Could not sync record to database.' };
  }

  /**
   * Faculty: Save Rubric Evaluation to database
   */
  static async saveEvaluation(
    sheetUrl: string,
    evaluation: StudentLabRecordSubmission
  ): Promise<{ success: boolean; message?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, message: 'Database URL not configured' };
    }

    const payload = {
      id: evaluation.id,
      studentEmail: evaluation.studentEmail,
      personalEmail: evaluation.personalEmail || evaluation.loggedGmail || '',
      deviceId: evaluation.deviceId || '',
      multiStudentAlert: evaluation.multiStudentAlert || '',
      regNo: evaluation.regNo,
      studentName: evaluation.studentName,
      status: evaluation.status,
      assessmentType: evaluation.assessmentType || 'LAB',
      rubrics: evaluation.rubrics,
      dynamicScores: evaluation.dynamicScores || {},
      maxTotalMarks: evaluation.maxTotalMarks,
      antiCheatingViolationsCount: evaluation.antiCheatingViolationsCount,
      facultyRemarks: evaluation.facultyRemarks,
      evaluatedBy: evaluation.evaluatedBy,
      evaluatedAt: evaluation.evaluatedAt || new Date().toISOString(),
    };

    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({ action: 'saveEvaluation', payload }),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, message: data.message };
        }
      }
    } catch (err) {
      console.warn('POST saveEvaluation failed, trying GET fallback:', err);
    }

    try {
      const encoded = encodeURIComponent(JSON.stringify(payload));
      const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=saveEvaluation&payload=${encoded}&t=${Date.now()}`;
      const response = await fetch(getUrl, {
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, message: data.message };
        }
      }
    } catch (getErr) {
      console.warn('GET fallback saveEvaluation failed:', getErr);
    }

    return { success: false, message: 'Failed to record evaluation in database.' };
  }

  /**
   * Fetch all rubric evaluations
   */
  static async fetchEvaluations(sheetUrl: string): Promise<StudentLabRecordSubmission[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getEvaluations&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data.map((item: any) => ({
            ...item,
            assessmentType: (String(item.assessmentType || 'LAB').trim().toUpperCase() === 'ESE'
              ? 'ESE'
              : 'LAB') as AssessmentType,
          }));
        }
      }
    } catch (err) {
      console.warn('Failed to fetch evaluations:', err);
    }
    return null;
  }

  /**
   * Fetch student submissions
   */
  static async fetchSubmissions(sheetUrl: string): Promise<Submission[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getSubmissions&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data.map((item: any) => {
            const rawEntry = String(item.entryType || '').trim().toUpperCase();
            const rawStatus = String(item.status || '').trim().toUpperCase();
            const entryType: 'SUBMIT' | 'RUN' =
              rawEntry === 'RUN' || rawStatus.startsWith('RUN') ? 'RUN' : 'SUBMIT';
            return {
              ...item,
              assessmentType: (String(item.assessmentType || 'LAB').trim().toUpperCase() === 'ESE'
                ? 'ESE'
                : 'LAB') as AssessmentType,
              entryType,
            };
          });
        }
      }
    } catch (err) {
      console.warn('Failed to fetch submissions:', err);
    }
    return null;
  }

  /**
   * Fetch proctoring violations
   */
  static async fetchViolations(sheetUrl: string): Promise<Violation[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getViolations&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data.map((item: any, idx: number) => ({
            id: item.id || `VIO_SHEET_${idx + 1}`,
            timestamp: String(item.timestamp || ''),
            studentEmail: String(item.studentEmail || ''),
            personalEmail: String(item.personalEmail || ''),
            deviceId: String(item.deviceId || ''),
            regNo: String(item.regNo || ''),
            studentName: String(item.studentName || ''),
            exerciseId: String(item.exerciseId || ''),
            type: (item.type || 'TAB_SWITCH') as Violation['type'],
            details: String(item.details || ''),
            severity: (item.severity === 'low' || item.severity === 'high' ? item.severity : 'medium') as Violation['severity'],
          }));
        }
      }
    } catch (err) {
      console.warn('Failed to fetch violations:', err);
    }
    return null;
  }

  /**
   * Fetch all student LoginAudit records (Mail ID & Device ID tracking)
   */
  static async fetchLoginAudit(sheetUrl: string): Promise<LoginAuditRecord[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getLoginAudit&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch LoginAudit:', err);
    }
    return null;
  }

  /**
   * Fetch enrolled students
   */
  static async fetchStudents(sheetUrl: string): Promise<StudentRecord[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getStudents&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch students from Google Sheets:', err);
    }
    return null;
  }

  /**
   * Save/enroll a student in the Students tab in Google Sheets
   */
  static async saveStudent(sheetUrl: string, student: StudentRecord): Promise<{ success: boolean; message?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, message: 'Database URL not configured' };
    }
    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({ action: 'addStudent', payload: student }),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) return { success: true, message: data.message };
      }
    } catch (err) {
      console.warn('POST addStudent failed, trying GET fallback:', err);
    }
    try {
      const encoded = encodeURIComponent(JSON.stringify(student));
      const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=addStudent&payload=${encoded}&t=${Date.now()}`;
      const response = await fetch(getUrl, {
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) return { success: true, message: data.message };
      }
    } catch (fallbackErr) {
      console.warn('GET fallback addStudent failed:', fallbackErr);
    }
    return { success: false, message: 'Failed to save student.' };
  }

  /**
   * Shared helper for Coordinator / Faculty action requests (POST with GET fallback)
   */
  private static async callAppsScriptAction(
    sheetUrl: string,
    action: string,
    payload: any
  ): Promise<any> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, error: 'Database URL (VITE_APPS_SCRIPT_URL or /api/db) is not configured.' };
    }
    const isNodeDb = SheetService.isNodeDbApi(sheetUrl);
    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({ action, payload }),
      });
      const text = await response.text();
      if (response.ok) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && parsed.error) {
            parsed.error = SheetService.formatAppsScriptError(parsed.error);
          }
          return parsed;
        } catch {
          return {
            success: false,
            error: isNodeDb
              ? 'Database API returned an unexpected non-JSON response. Check backend service status.'
              : 'Apps Script returned HTML instead of JSON. Deploy Code.gs as a New version with "Who has access: Anyone".',
          };
        }
      }
      if (isNodeDb) {
        try {
          const errParsed = JSON.parse(text);
          if (errParsed && errParsed.error) {
            return { success: false, error: String(errParsed.error) };
          }
        } catch {
          // Ignore non-JSON error body
        }
        return {
          success: false,
          error: `Database API returned HTTP ${response.status}. Check Render logs and Supabase environment variables.`,
        };
      }
    } catch (err: any) {
      if (isNodeDb) {
        return {
          success: false,
          error: `Unable to reach database backend (${err?.message || 'network error'}). Check if the Render service is running.`,
        };
      }
      console.warn(`POST ${action} failed, trying GET fallback:`, err);
    }

    try {
      const encoded = encodeURIComponent(JSON.stringify(payload || {}));
      const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=${encodeURIComponent(action)}&payload=${encoded}&t=${Date.now()}`;
      const response = await fetch(getUrl, {
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const text = await response.text();
        try {
          const parsed = JSON.parse(text);
          if (parsed && parsed.error) {
            parsed.error = SheetService.formatAppsScriptError(parsed.error);
          }
          return parsed;
        } catch {
          return {
            success: false,
            error: 'Apps Script returned HTML instead of JSON. Deploy Code.gs as a New version.',
          };
        }
      }
    } catch (fallbackErr: any) {
      return { success: false, error: `Connection failed: ${fallbackErr.message}` };
    }
    return { success: false, error: 'Unable to reach database backend.' };
  }

  static async coordinatorLogin(
    sheetUrl: string,
    username: string,
    password: string
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const data = await SheetService.callAppsScriptAction(sheetUrl, 'coordinatorLogin', {
      username: username.trim(),
      password,
    });
    if (data && data.success) {
      return {
        success: true,
        user: {
          role: 'COORDINATOR',
          username: data.username || 'coordinator',
          email: data.officialEmail || data.email || '',
          name: data.name || 'Course Coordinator',
          department: data.department || 'Course Administration',
          verifiedViaSheet: true,
          mustChangePassword: Boolean(data.mustChangePassword),
        },
      };
    }
    return { success: false, error: data?.error || 'Invalid Coordinator credentials.' };
  }

  static async coordinatorChangePassword(
    sheetUrl: string,
    currentPassword: string,
    newPassword: string,
    officialEmail?: string
  ): Promise<{ success: boolean; officialEmail?: string; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'coordinatorChangePassword', {
      currentPassword,
      newPassword,
      officialEmail: (officialEmail || '').trim().toLowerCase(),
    });
  }

  static async coordinatorSendOtp(
    sheetUrl: string,
    email: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'coordinatorSendOtp', {
      email: email.trim().toLowerCase(),
    });
  }

  static async coordinatorVerifyOtp(
    sheetUrl: string,
    email: string,
    otp: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'coordinatorVerifyOtp', {
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
    });
  }

  static async coordinatorResetPassword(
    sheetUrl: string,
    email: string,
    otp: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'coordinatorResetPassword', {
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
      newPassword,
    });
  }

  static async fetchFaculty(sheetUrl: string): Promise<FacultyRecord[] | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getFaculty&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch faculty list:', err);
    }
    return null;
  }

  static async saveFaculty(
    sheetUrl: string,
    handler: FacultyRecord,
    originalEmail?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'saveFaculty', {
      email: handler.email.trim().toLowerCase(),
      name: handler.name.trim(),
      department: handler.department.trim(),
      section: (handler.section || 'ALL').trim(),
      batch: (handler.batch || 'ALL').trim(),
      originalEmail: originalEmail ? originalEmail.trim().toLowerCase() : undefined,
    });
  }

  static async deleteFaculty(
    sheetUrl: string,
    email: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'deleteFaculty', {
      email: email.trim().toLowerCase(),
    });
  }

  /**
   * Fetch live Exam Mode configuration (LAB vs ESE Practical Mode)
   */
  static async fetchExamConfig(sheetUrl: string): Promise<ExamModeConfig> {
    const fallback: ExamModeConfig = {
      eseEnabled: false,
      eseTitle: 'End Semester Practical Examination',
    };
    if (!sheetUrl || !sheetUrl.startsWith('http')) return fallback;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getExamConfig&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (data && typeof data.eseEnabled !== 'undefined') {
          return {
            eseEnabled: Boolean(data.eseEnabled),
            eseTitle: String(data.eseTitle || 'End Semester Practical Examination'),
            updatedBy: data.updatedBy || '',
            updatedAt: data.updatedAt || '',
          };
        }
      }
    } catch (err) {
      console.warn('Failed to fetch ExamConfig:', err);
    }
    return fallback;
  }

  /**
   * Faculty: Save Exam Mode toggle (ESE ON/OFF) & Exam Title
   */
  static async saveExamConfig(
    sheetUrl: string,
    config: ExamModeConfig
  ): Promise<{ success: boolean; eseEnabled?: boolean; eseTitle?: string; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'saveExamConfig', {
      eseEnabled: Boolean(config.eseEnabled),
      eseTitle: (config.eseTitle || 'End Semester Practical Examination').trim(),
      updatedBy: config.updatedBy || 'Faculty Admin',
    });
  }

  /**
   * Fetch dynamic LAB and ESE Rubric criteria
   */
  static async fetchRubricTemplates(sheetUrl: string): Promise<DynamicRubricConfig> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return DEFAULT_RUBRIC_CONFIG;
    try {
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=getRubricTemplates&t=${Date.now()}`;
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (data && (Array.isArray(data.LAB) || Array.isArray(data.ESE))) {
          const sanitizeList = (list: any[], fallbackList: RubricCriterion[]): RubricCriterion[] => {
            if (!Array.isArray(list) || list.length === 0) return fallbackList;
            return list
              .filter((c) => c && String(c.label || '').trim().length > 0)
              .map((c, idx) => ({
                id: String(c.id || `crit_${idx + 1}`).trim(),
                label: String(c.label).trim(),
                description: String(c.description || '').trim(),
                maxMarks: Math.max(0.5, Number(c.maxMarks) || 1),
                autoRule: (c.autoRule || 'MANUAL') as RubricAutoRule,
              }));
          };

          return {
            LAB: sanitizeList(data.LAB, DEFAULT_RUBRIC_CONFIG.LAB),
            ESE: sanitizeList(data.ESE, DEFAULT_RUBRIC_CONFIG.ESE),
          };
        }
      }
    } catch (err) {
      console.warn('Failed to fetch RubricTemplates from Google Sheets:', err);
    }
    return DEFAULT_RUBRIC_CONFIG;
  }

  /**
   * Faculty: Save customized LAB & ESE Rubric criteria to RubricTemplates tab
   */
  static async saveRubricTemplates(
    sheetUrl: string,
    config: DynamicRubricConfig
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return SheetService.callAppsScriptAction(sheetUrl, 'saveRubricTemplates', config);
  }

  /**
   * Student: Persist code draft to Google Sheet Drafts tab (with safe fallback if unavailable)
   */
  static async saveDraft(
    sheetUrl: string,
    draft: { studentEmail: string; regNo: string; exerciseId: string; code: string }
  ): Promise<{ success: boolean; updatedAt?: string; message?: string; error?: string }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) {
      return { success: false, error: 'Database URL not configured' };
    }
    try {
      const response = await fetch(sheetUrl, {
        method: 'POST',
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body: JSON.stringify({ action: 'saveDraft', payload: draft }),
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data && data.success) {
          return { success: true, updatedAt: data.updatedAt, message: data.message };
        }
        if (data && data.error) {
          return { success: false, error: data.error };
        }
      }
    } catch {
      // Ignore network errors and try compact GET fallback if short enough
    }

    try {
      if ((draft.code || '').length <= 1500 && !SheetService.isNodeDbApi(sheetUrl)) {
        const encoded = encodeURIComponent(JSON.stringify(draft));
        const getUrl = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}action=saveDraft&payload=${encoded}&t=${Date.now()}`;
        const response = await fetch(getUrl, { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json().catch(() => null);
          if (data && data.success) {
            return { success: true, updatedAt: data.updatedAt, message: data.message };
          }
          if (data && data.error) {
            return { success: false, error: data.error };
          }
        }
      }
    } catch {
      // Silent fallback to local draft storage
    }

    return { success: false, error: 'Database draft sync unavailable.' };
  }

  /**
   * Flush a draft during page hide/unload while preserving x-api-key header for /api/db
   */
  static flushDraftOnUnload(
    sheetUrl: string,
    draft: { studentEmail: string; regNo: string; exerciseId: string; code: string }
  ): void {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return;
    const body = JSON.stringify({ action: 'saveDraft', payload: draft });
    if (SheetService.isNodeDbApi(sheetUrl)) {
      fetch(sheetUrl, {
        method: 'POST',
        keepalive: true,
        headers: SheetService.getFetchHeaders(sheetUrl, true),
        body,
      }).catch(() => {
        // Ignore unload flush errors
      });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
      navigator.sendBeacon(sheetUrl, blob);
    }
  }

  /**
   * Student: Remove saved draft when resetting boilerplate
   */
  static async deleteDraft(
    sheetUrl: string,
    draft: { studentEmail: string; regNo: string; exerciseId: string }
  ): Promise<{ success: boolean }> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return { success: false };
    try {
      const res = await SheetService.callAppsScriptAction(sheetUrl, 'deleteDraft', draft);
      return { success: Boolean(res && res.success) };
    } catch {
      return { success: false };
    }
  }

  /**
   * Student: Fetch saved code drafts
   */
  static async fetchDrafts(
    sheetUrl: string,
    regNo?: string,
    email?: string
  ): Promise<Array<{ exerciseId: string; code: string; updatedAt: string }> | null> {
    if (!sheetUrl || !sheetUrl.startsWith('http')) return null;
    if (!regNo && !email) return null;
    try {
      const params = new URLSearchParams({
        action: 'getDrafts',
        regNo: (regNo || '').trim().toUpperCase(),
        email: (email || '').trim().toLowerCase(),
      });
      const url = `${sheetUrl}${sheetUrl.includes('?') ? '&' : '?'}&${params.toString()}&t=${Date.now()}`.replace('?&', '?');
      const response = await fetch(url, {
        cache: 'no-store',
        headers: SheetService.getFetchHeaders(sheetUrl, false),
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return data
            .filter((d: any) => d && typeof d.exerciseId === 'string' && typeof d.code === 'string')
            .map((d: any) => ({
              exerciseId: String(d.exerciseId).trim(),
              code: String(d.code),
              updatedAt: String(d.updatedAt || ''),
            }));
        }
      }
    } catch {
      // Ignore if Apps Script is older version or unreachable
    }
    return null;
  }
}
