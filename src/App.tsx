import React, { useState } from 'react';
import {
  AssessmentType,
  DEFAULT_RUBRIC_CONFIG,
  DynamicRubricConfig,
  ExamModeConfig,
  Exercise,
  FacultyRecord,
  StudentRecord,
  Submission,
  SystemSettings,
  User,
  Violation,
  StudentLabRecordSubmission,
  LoginAuditRecord,
} from './types';
import { Header } from './components/Header';
import { FacultyDashboard } from './components/FacultyPortal/FacultyDashboard';
import { StudentDashboard } from './components/StudentPortal/StudentDashboard';
import { CoordinatorAuthCard } from './components/CoordinatorPortal/CoordinatorAuthCard';
import { CoordinatorDashboard } from './components/CoordinatorPortal/CoordinatorDashboard';
import { AuthModal } from './components/AuthModal';
import { UserManualModal } from './components/UserManualModal';
import { CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { SheetService } from './services/sheetService';
import { getOrCreateDeviceId, getSavedPersonalEmail } from './utils/deviceAudit';
import {
  buildLegacyRubricBreakdown,
  computeAutoDynamicScores,
} from './utils/rubricScoring';
import { isOfficialSubmission } from './utils/submissionHelpers';

function detectPortalFromUrl(): 'faculty' | 'student' | 'coordinator' {
  if (typeof window === 'undefined') return 'student';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const search = window.location.search.toLowerCase();

  if (path.includes('/coordinator') || hash.includes('coordinator') || search.includes('coordinator')) {
    return 'coordinator';
  }
  if (path.includes('/faculty') || hash.includes('faculty') || search.includes('faculty')) {
    return 'faculty';
  }
  if (path.includes('/student') || hash.includes('student') || search.includes('student')) {
    return 'student';
  }
  return 'student';
}

const FACULTY_STORAGE_KEY = 'javalab_pro_user_faculty';
const STUDENT_STORAGE_KEY = 'javalab_pro_user_student';
const COORDINATOR_STORAGE_KEY = 'javalab_pro_user_coordinator';

export default function App() {
  const initialPortal = detectPortalFromUrl();

  // Navigation & User State
  const [currentTab, setCurrentTab] = useState<'faculty' | 'student' | 'coordinator'>(initialPortal);

  const getStoredUser = (portal: 'faculty' | 'student' | 'coordinator'): User => {
    try {
      const key =
        portal === 'coordinator'
          ? COORDINATOR_STORAGE_KEY
          : portal === 'faculty'
          ? FACULTY_STORAGE_KEY
          : STUDENT_STORAGE_KEY;
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved) as User;
        const expectedRole =
          portal === 'coordinator' ? 'COORDINATOR' : portal === 'faculty' ? 'FACULTY' : 'STUDENT';
        if (parsed && parsed.email && parsed.verifiedViaSheet === true && parsed.role === expectedRole) {
          return parsed;
        }
      }
    } catch (e) {}

    return {
      role: portal === 'coordinator' ? 'COORDINATOR' : portal === 'faculty' ? 'FACULTY' : 'STUDENT',
      email: '',
      name: '',
      regNo: '',
      department: portal === 'coordinator' ? 'Course Administration' : 'Department of Computer Applications',
      verifiedViaSheet: false,
    };
  };

  const [currentUser, setCurrentUser] = useState<User>(() => getStoredUser(initialPortal));

  // Listen to hash / URL changes
  React.useEffect(() => {
    const handleUrlChange = () => {
      const portal = detectPortalFromUrl();
      setCurrentTab(portal);
      setCurrentUser(getStoredUser(portal));
    };

    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);

  const handleSelectTab = (tab: 'faculty' | 'student' | 'coordinator') => {
    setCurrentTab(tab);
    window.location.hash = '#/' + tab;
    if (tab === 'student' && currentUser.role === 'FACULTY' && currentUser.verifiedViaSheet) {
      return;
    }
    setCurrentUser(getStoredUser(tab));
  };

  // Database Data States (loaded strictly from Google Sheets; never pre-populated from hardcoded mock programs)
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [faculty, setFaculty] = useState<FacultyRecord[]>([]);

  const [evaluations, setEvaluations] = useState<StudentLabRecordSubmission[]>([]);
  const [loginAudit, setLoginAudit] = useState<LoginAuditRecord[]>([]);

  const [examConfig, setExamConfig] = useState<ExamModeConfig>({
    eseEnabled: false,
    eseTitle: 'End Semester Practical Examination',
  });
  const [rubricConfig, setRubricConfig] = useState<DynamicRubricConfig>(DEFAULT_RUBRIC_CONFIG);

  // System Settings read exclusively from environment variables (.env / GitHub Actions Variables)
  const [settings] = useState<SystemSettings>(() => {
    const rawRenderUrl = ((import.meta as any).env.VITE_RENDER_SERVICE_URL || '').trim().replace(/\/+$/, '');
    const normalizedRenderUrl =
      rawRenderUrl && !rawRenderUrl.includes(',') && !rawRenderUrl.endsWith('/execute') && rawRenderUrl.startsWith('http')
        ? `${rawRenderUrl}/execute`
        : rawRenderUrl;

    const firstRenderBase =
      rawRenderUrl
        .split(/[,;\n]+/)
        .map((u: string) => u.trim().replace(/\/+$/, '').replace(/\/execute$/i, ''))
        .find((u: string) => u.startsWith('http') && !u.includes('YOUR-RENDER-APP-NAME')) || '';

    const dbProvider = ((import.meta as any).env.VITE_DB_PROVIDER || '').trim().toLowerCase();
    const envDbApiUrl = ((import.meta as any).env.VITE_DB_API_URL || '').trim().replace(/\/+$/, '');
    const envSheetsUrl = ((import.meta as any).env.VITE_APPS_SCRIPT_URL || '').trim();
    const savedSheetsUrl = !envSheetsUrl && typeof window !== 'undefined'
      ? (localStorage.getItem('javalab_sheets_url') || '').trim()
      : '';

    const resolvedDbUrl =
      dbProvider === 'supabase'
        ? envDbApiUrl || (firstRenderBase ? `${firstRenderBase}/api/db` : '')
        : envSheetsUrl || savedSheetsUrl || envDbApiUrl || (firstRenderBase ? `${firstRenderBase}/api/db` : '');

    const resolvedApiSecret = ((import.meta as any).env.VITE_API_SECRET || '').trim();
    if (resolvedApiSecret) {
      SheetService.setApiSecret(resolvedApiSecret);
    }

    return {
      renderServiceUrl: normalizedRenderUrl,
      apiSecret: resolvedApiSecret,
      googleSheetsUrl: resolvedDbUrl,
      enforceFullscreen: true,
      blockCopyPaste: true,
      trackTabSwitches: true,
      useBuiltinRunner: false,
    };
  });

  const isSupabaseDb = /\/api\/db(?:[/?]|$)/i.test(settings.googleSheetsUrl || '');
  const dbLabel = isSupabaseDb ? 'Supabase Database' : 'Google Sheet';
  const dbHint = isSupabaseDb
    ? 'Check Render runner / Supabase environment variables.'
    : 'Check Apps Script deployment.';

  const [isInitialSheetSync, setIsInitialSheetSync] = useState<boolean>(() =>
    Boolean(settings.googleSheetsUrl && settings.googleSheetsUrl.startsWith('http'))
  );

  const syncAllFromSheets = React.useCallback(
    async (sheetUrl: string) => {
      if (!sheetUrl || !sheetUrl.startsWith('http')) return null;

      const [
        freshExercises,
        freshFaculty,
        freshStudents,
        freshSubs,
        freshViolations,
        freshEvals,
        freshAudit,
        freshExamCfg,
        freshRubrics,
      ] = await Promise.all([
        SheetService.fetchActiveExercises(sheetUrl),
        SheetService.fetchFaculty(sheetUrl),
        SheetService.fetchStudents(sheetUrl),
        SheetService.fetchSubmissions(sheetUrl),
        SheetService.fetchViolations(sheetUrl),
        SheetService.fetchEvaluations(sheetUrl),
        SheetService.fetchLoginAudit(sheetUrl),
        SheetService.fetchExamConfig(sheetUrl),
        SheetService.fetchRubricTemplates(sheetUrl),
      ]);

      if (freshExercises !== null) setExercises(freshExercises);
      if (freshFaculty !== null) setFaculty(freshFaculty);
      if (freshStudents !== null) setStudents(freshStudents);
      if (freshSubs !== null) setSubmissions(freshSubs);
      if (freshViolations !== null) setViolations(freshViolations);
      if (freshEvals !== null) {
        setEvaluations(freshEvals);
      }
      if (freshAudit !== null) {
        setLoginAudit(freshAudit);
      }
      setExamConfig(freshExamCfg);
      setRubricConfig(freshRubrics);

      return {
        exercisesCount: freshExercises?.length ?? 0,
        studentsCount: freshStudents?.length ?? 0,
        submissionsCount: freshSubs?.length ?? 0,
        evaluationsCount: freshEvals?.length ?? 0,
        violationsCount: freshViolations?.length ?? 0,
      };
    },
    []
  );

  // Sync exercises, faculty, students, evaluations, submissions, violations, loginAudit, examConfig & rubricConfig directly from Google Sheets
  React.useEffect(() => {
    // Reclaim browser localStorage quota previously used by unused evaluation/audit caches so Save Draft always succeeds
    try {
      localStorage.removeItem('javalab_pro_evaluations');
      localStorage.removeItem('javalab_pro_login_audit');
    } catch (e) {}

    if (settings.googleSheetsUrl && settings.googleSheetsUrl.startsWith('http')) {
      setIsInitialSheetSync(true);
      syncAllFromSheets(settings.googleSheetsUrl).finally(() => {
        setIsInitialSheetSync(false);
      });
    } else {
      setIsInitialSheetSync(false);
    }
  }, [settings.googleSheetsUrl, syncAllFromSheets]);

  // Also re-sync live Google Sheet state whenever Faculty or Student opens/logs into their portal
  React.useEffect(() => {
    if (
      (currentTab === 'faculty' || currentTab === 'student') &&
      currentUser.verifiedViaSheet &&
      settings.googleSheetsUrl &&
      settings.googleSheetsUrl.startsWith('http')
    ) {
      syncAllFromSheets(settings.googleSheetsUrl);
    }
  }, [currentTab, currentUser.verifiedViaSheet, settings.googleSheetsUrl, syncAllFromSheets]);

  // Keep active Faculty / Student Section & Batch synchronized with live Google Sheet records (including cached localStorage logins)
  React.useEffect(() => {
    if (!currentUser.verifiedViaSheet) return;
    const cleanEmail = (currentUser.email || '').trim().toLowerCase();
    const cleanReg = (currentUser.regNo || '').trim().toUpperCase();

    if (currentUser.role === 'FACULTY' && faculty.length > 0 && cleanEmail) {
      const matched = faculty.find((f) => (f.email || '').trim().toLowerCase() === cleanEmail);
      if (matched) {
        const nextSec = (matched.section || 'ALL').trim().toUpperCase();
        const nextBatch = (matched.batch || 'ALL').trim().toUpperCase();
        const nextDept = matched.department || currentUser.department;
        const nextName = matched.name || currentUser.name;
        if (
          currentUser.section !== nextSec ||
          currentUser.batch !== nextBatch ||
          currentUser.department !== nextDept ||
          currentUser.name !== nextName
        ) {
          const updated: User = {
            ...currentUser,
            section: nextSec,
            batch: nextBatch,
            department: nextDept,
            name: nextName,
          };
          setCurrentUser(updated);
          try {
            localStorage.setItem(FACULTY_STORAGE_KEY, JSON.stringify(updated));
          } catch (e) {}
        }
      }
    } else if (currentUser.role === 'STUDENT' && students.length > 0 && (cleanEmail || cleanReg)) {
      const matched = students.find(
        (s) =>
          (cleanReg && (s.regNo || '').trim().toUpperCase() === cleanReg) ||
          (cleanEmail && (s.email || '').trim().toLowerCase() === cleanEmail)
      );
      if (matched) {
        const nextSec = (matched.section || 'A').trim().toUpperCase();
        const nextBatch = (matched.batch || 'A').trim().toUpperCase();
        const nextDept = matched.department || currentUser.department;
        const nextName = matched.name || currentUser.name;
        if (
          currentUser.section !== nextSec ||
          currentUser.batch !== nextBatch ||
          currentUser.department !== nextDept ||
          currentUser.name !== nextName
        ) {
          const updated: User = {
            ...currentUser,
            section: nextSec,
            batch: nextBatch,
            department: nextDept,
            name: nextName,
          };
          setCurrentUser(updated);
          try {
            localStorage.setItem(STUDENT_STORAGE_KEY, JSON.stringify(updated));
          } catch (e) {}
        }
      }
    }
  }, [faculty, students, currentUser]);

  // Modals
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'warn' } | null>(null);

  const showToast = (text: string, type: 'success' | 'warn' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Faculty: Save / Schedule new exercise
  const handleSaveExercise = async (newEx: Exercise) => {
    // 1. Immediate local update
    setExercises((prev) => {
      const idx = prev.findIndex((e) => e.id === newEx.id);
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = newEx;
        return copy;
      }
      return [newEx, ...prev];
    });

    // 2. Sync to live Google Sheet Exercises tab with Starter Code
    if (settings.googleSheetsUrl) {
      showToast(`Saving "${newEx.title}" to ${dbLabel}...`);
      const syncResult = await SheetService.saveExercise(settings.googleSheetsUrl, newEx);
      if (syncResult.success) {
        showToast(`Synced "${newEx.title}" to ${dbLabel} with Starter Code!`);
        const fresh = await SheetService.fetchActiveExercises(settings.googleSheetsUrl);
        if (fresh !== null) setExercises(fresh);
      } else {
        showToast(`Saved locally. Warning: ${syncResult.message || dbHint}`, 'warn');
      }
    } else {
      showToast(`Exercise "${newEx.title}" scheduled locally (database URL not configured).`, 'warn');
    }
  };

  // Faculty: Delete exercise
  const handleDeleteExercise = async (exerciseId: string) => {
    const target = exercises.find((e) => e.id === exerciseId);
    setExercises((prev) => prev.filter((e) => e.id !== exerciseId));

    if (settings.googleSheetsUrl) {
      const res = await SheetService.deleteExercise(settings.googleSheetsUrl, exerciseId);
      if (res.success) {
        showToast(`Removed "${target?.title || exerciseId}" from portal and ${dbLabel}.`);
      } else {
        showToast(`Removed locally. Warning: ${res.message || res.error || dbHint}`, 'warn');
      }
    } else {
      showToast(`Removed "${target?.title || exerciseId}" locally.`);
    }
  };

  // Faculty: Add student to roster & database
  const handleAddStudent = async (newStu: StudentRecord) => {
    setStudents((prev) => [newStu, ...prev]);
    if (settings.googleSheetsUrl) {
      const res = await SheetService.saveStudent(settings.googleSheetsUrl, newStu);
      if (res.success) {
        showToast(`Student ${newStu.name} (${newStu.regNo}) synced to ${dbLabel}!`);
        return;
      }
    }
    showToast(`Student ${newStu.name} (${newStu.regNo}) added locally.`);
  };

  // Coordinator: Refresh Course Handlers from database
  const handleRefreshFaculty = async () => {
    if (!settings.googleSheetsUrl) {
      showToast('Database URL is not configured.', 'warn');
      return;
    }
    const freshFaculty = await SheetService.fetchFaculty(settings.googleSheetsUrl);
    if (freshFaculty !== null) {
      setFaculty(freshFaculty);
      showToast(`Synced ${freshFaculty.length} course teacher(s) from ${dbLabel}.`);
    } else {
      showToast(`Unable to reach ${dbLabel} right now.`, 'warn');
    }
  };

  // Coordinator: Add or Edit Course Handler in database
  const handleSaveFaculty = async (
    handler: FacultyRecord,
    originalEmail?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> => {
    if (!settings.googleSheetsUrl) {
      return { success: false, error: 'Database URL is not configured.' };
    }
    const res = await SheetService.saveFaculty(settings.googleSheetsUrl, handler, originalEmail);
    if (res.success) {
      const freshFaculty = await SheetService.fetchFaculty(settings.googleSheetsUrl);
      if (freshFaculty !== null && freshFaculty.length > 0) {
        setFaculty(freshFaculty);
      } else {
        setFaculty((prev) => {
          const targetKey = (originalEmail || handler.email).toLowerCase();
          const idx = prev.findIndex((f) => f.email.toLowerCase() === targetKey);
          if (idx !== -1) {
            return prev.map((f, i) => (i === idx ? handler : f));
          }
          return [...prev, handler];
        });
      }
      showToast(res.message || `Saved ${handler.name} to ${dbLabel}!`);
    }
    return res;
  };

  // Coordinator: Delete Course Handler from database
  const handleDeleteFaculty = async (
    email: string
  ): Promise<{ success: boolean; message?: string; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!settings.googleSheetsUrl) {
      return { success: false, error: 'Database URL is not configured.' };
    }
    const res = await SheetService.deleteFaculty(settings.googleSheetsUrl, cleanEmail);
    if (res.success) {
      const freshFaculty = await SheetService.fetchFaculty(settings.googleSheetsUrl);
      if (freshFaculty !== null) {
        setFaculty(freshFaculty);
      } else {
        setFaculty((prev) => prev.filter((f) => f.email.toLowerCase() !== cleanEmail));
      }
      showToast(res.message || `Deleted ${cleanEmail} from ${dbLabel}.`);
    }
    return res;
  };

  const handleUpdateCoordinatorUser = (updated: User) => {
    setCurrentUser(updated);
    try {
      localStorage.setItem(COORDINATOR_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {}
    showToast(`Coordinator password & profile updated in ${dbLabel}!`);
  };

  // Faculty: Manually trigger re-sync from database
  const handleRefreshFromSheets = async () => {
    if (settings.googleSheetsUrl) {
      showToast(`Syncing exercises, submissions, evaluations, violations & ESE config from ${dbLabel}...`);
      const summary = await syncAllFromSheets(settings.googleSheetsUrl);
      if (summary) {
        showToast(
          `Synced ${summary.exercisesCount} question(s), ${summary.submissionsCount} submission(s), ${summary.evaluationsCount} evaluation(s), ${summary.violationsCount} violation(s)!`
        );
      }
    } else {
      showToast('Database URL is not configured.', 'warn');
    }
  };

  // Faculty: Save Exam Mode (LAB vs ESE Practical)
  const handleSaveExamConfig = async (nextConfig: ExamModeConfig) => {
    setExamConfig(nextConfig);
    if (settings.googleSheetsUrl) {
      const res = await SheetService.saveExamConfig(settings.googleSheetsUrl, nextConfig);
      if (res.success) {
        showToast(res.message || `ESE Practical Mode ${nextConfig.eseEnabled ? 'ENABLED' : 'DISABLED'}`);
      } else {
        showToast(res.error || `Updated locally. ${dbHint}`, 'warn');
      }
    } else {
      showToast(`ESE Practical Mode ${nextConfig.eseEnabled ? 'ENABLED' : 'DISABLED'} locally.`);
    }
  };

  // Faculty: Save Customized LAB & ESE Rubrics
  const handleSaveRubricConfig = async (nextRubrics: DynamicRubricConfig) => {
    setRubricConfig(nextRubrics);
    if (settings.googleSheetsUrl) {
      const res = await SheetService.saveRubricTemplates(settings.googleSheetsUrl, nextRubrics);
      if (res.success) {
        showToast(res.message || `LAB & ESE rubrics saved to ${dbLabel}!`);
      } else {
        showToast(res.error || `Saved locally. ${dbHint}`, 'warn');
      }
    } else {
      showToast('LAB & ESE rubrics updated locally.');
    }
  };

  // Faculty: Save Evaluation (scoped cleanly by regNo + assessmentType)
  const handleSaveEvaluation = async (evaluation: StudentLabRecordSubmission) => {
    const evalType: AssessmentType = evaluation.assessmentType === 'ESE' ? 'ESE' : 'LAB';
    const normalizedEval: StudentLabRecordSubmission = {
      ...evaluation,
      assessmentType: evalType,
    };

    setEvaluations((prev) => {
      const idx = prev.findIndex(
        (e) =>
          e.regNo.trim().toUpperCase() === normalizedEval.regNo.trim().toUpperCase() &&
          (e.assessmentType === 'ESE' ? 'ESE' : 'LAB') === evalType
      );
      const updated =
        idx !== -1
          ? prev.map((item, i) => (i === idx ? normalizedEval : item))
          : [normalizedEval, ...prev];
      return updated;
    });

    showToast(`${evalType} evaluation for ${normalizedEval.studentName} (${normalizedEval.regNo}) saved!`);

    if (settings.googleSheetsUrl) {
      const res = await SheetService.saveEvaluation(settings.googleSheetsUrl, normalizedEval);
      if (res.success) {
        showToast(`Synced ${evalType} evaluation to ${dbLabel}!`);
      } else {
        showToast(`Saved locally. ${res.message || dbHint}`, 'warn');
      }
    }
  };

  // Faculty: Auto-Evaluate All pending records for a given assessmentType ('LAB' or 'ESE')
  const handleAutoEvaluateAll = async (assessmentType: AssessmentType) => {
    const criteria = rubricConfig[assessmentType] || DEFAULT_RUBRIC_CONFIG[assessmentType];
    const modeExercises = exercises.filter(
      (ex) => (ex.assessmentType === 'ESE' ? 'ESE' : 'LAB') === assessmentType
    );
    const modeExerciseIds = new Set(modeExercises.map((e) => e.id));
    const modeSubmissions = submissions.filter((s) => {
      if (!isOfficialSubmission(s)) return false;
      if (s.assessmentType === 'ESE' || s.assessmentType === 'LAB') {
        return s.assessmentType === assessmentType;
      }
      if (modeExerciseIds.has(s.exerciseId)) return true;
      return assessmentType === 'LAB';
    });
    const modeEvaluations = evaluations.filter(
      (e) => (e.assessmentType === 'ESE' ? 'ESE' : 'LAB') === assessmentType
    );

    const evaluatedMap = new Map<string, StudentLabRecordSubmission>(
      modeEvaluations.map((e) => [e.regNo.trim().toUpperCase(), e])
    );

    const candidateMap = new Map<
      string,
      { regNo: string; name: string; email: string; department: string }
    >();

    modeEvaluations.forEach((ev) => {
      const reg = (ev.regNo || '').trim().toUpperCase();
      if (!reg) return;
      candidateMap.set(reg, {
        regNo: reg,
        name: ev.studentName || `Student ${reg}`,
        email: ev.studentEmail || '',
        department: ev.department || 'Department of Computer Applications',
      });
    });

    modeSubmissions.forEach((sub) => {
      const reg = (sub.regNo || '').trim().toUpperCase();
      if (!reg || candidateMap.has(reg)) return;
      candidateMap.set(reg, {
        regNo: reg,
        name: sub.studentName || `Student ${reg}`,
        email: sub.studentEmail || '',
        department: 'Department of Computer Applications',
      });
    });

    if (assessmentType === 'LAB') {
      students.forEach((stu) => {
        const reg = (stu.regNo || '').trim().toUpperCase();
        if (!reg || candidateMap.has(reg)) return;
        candidateMap.set(reg, {
          regNo: reg,
          name: stu.name || `Student ${reg}`,
          email: stu.email || '',
          department: stu.department || 'Department of Computer Applications',
        });
      });
    }

    const updatedEvals: StudentLabRecordSubmission[] = [...evaluations];
    let evaluatedCount = 0;

    for (const candidate of candidateMap.values()) {
      const current = evaluatedMap.get(candidate.regNo);
      const alreadyApproved =
        current &&
        (current.isVerifiedAndApproved ||
          current.status === 'EVALUATED_APPROVED' ||
          current.status === 'APPROVED');
      if (alreadyApproved) continue;

      const stuSubmissions = modeSubmissions.filter(
        (s) => s.regNo.trim().toUpperCase() === candidate.regNo
      );
      const stuViolations = violations.filter(
        (v) => v.regNo.trim().toUpperCase() === candidate.regNo
      );

      const { scores, total, maxTotal, passedCount } = computeAutoDynamicScores(
        criteria,
        modeExercises,
        stuSubmissions,
        stuViolations,
        Boolean(current)
      );
      const rubricData = buildLegacyRubricBreakdown(scores, total, assessmentType);

      const newEval: StudentLabRecordSubmission = {
        ...(current || {}),
        id: current?.id || `eval_${assessmentType}_${Date.now()}_${candidate.regNo}`,
        timestamp: new Date().toISOString(),
        assessmentType,
        regNo: candidate.regNo,
        studentName: candidate.name,
        studentEmail: candidate.email,
        personalEmail: current?.personalEmail || current?.loggedGmail || '',
        loggedGmail: current?.loggedGmail || current?.personalEmail || '',
        deviceId: current?.deviceId || '',
        multiStudentAlert: current?.multiStudentAlert || '',
        department: candidate.department,
        submissionDate: current?.submissionDate || new Date().toISOString().split('T')[0],
        status: 'EVALUATED_APPROVED',
        completedExercisesCount: passedCount,
        totalExercisesCount: modeExercises.length,
        antiCheatingViolationsCount: stuViolations.length,
        violationsCount: stuViolations.length,
        isVerifiedAndApproved: true,
        rubric: rubricData,
        rubrics: rubricData,
        dynamicScores: scores,
        maxTotalMarks: maxTotal,
        facultyRemarks:
          current?.facultyRemarks && !current.facultyRemarks.includes('Awaiting faculty')
            ? current.facultyRemarks
            : `Auto-evaluated on ${assessmentType} criteria (${criteria
                .map((c) => `${c.label}: ${c.maxMarks}`)
                .join(', ')}).`,
        evaluatedBy: currentUser.name || 'Faculty Evaluator',
        evaluatedAt: new Date().toISOString(),
      };

      const idx = updatedEvals.findIndex(
        (e) =>
          e.regNo.trim().toUpperCase() === candidate.regNo &&
          (e.assessmentType === 'ESE' ? 'ESE' : 'LAB') === assessmentType
      );
      if (idx !== -1) {
        updatedEvals[idx] = newEval;
      } else {
        updatedEvals.unshift(newEval);
      }
      evaluatedCount++;

      if (settings.googleSheetsUrl) {
        SheetService.saveEvaluation(settings.googleSheetsUrl, newEval);
      }
    }

    if (evaluatedCount === 0) {
      showToast(`No pending ${assessmentType} student records to auto-evaluate.`, 'warn');
      return;
    }

    setEvaluations(updatedEvals);

    showToast(`Auto-evaluated and approved ${evaluatedCount} pending ${assessmentType} record(s)!`);
  };

  // Student: Submit Lab Record to Faculty
  const handleSubmitLabRecord = async (recordSubmission: StudentLabRecordSubmission) => {
    const recType: AssessmentType = recordSubmission.assessmentType === 'ESE' ? 'ESE' : 'LAB';
    const normalized: StudentLabRecordSubmission = {
      ...recordSubmission,
      assessmentType: recType,
    };

    setEvaluations((prev) => {
      const idx = prev.findIndex(
        (e) =>
          e.regNo.trim().toUpperCase() === normalized.regNo.trim().toUpperCase() &&
          (e.assessmentType === 'ESE' ? 'ESE' : 'LAB') === recType
      );
      const updated =
        idx !== -1 ? prev.map((item, i) => (i === idx ? normalized : item)) : [normalized, ...prev];
      return updated;
    });

    showToast('Lab Record submitted to Faculty!');

    if (settings.googleSheetsUrl) {
      const res = await SheetService.submitLabRecord(settings.googleSheetsUrl, normalized);
      if (res.success) {
        showToast(`Record submission synced to ${dbLabel}!`);
      }
    }
  };

  // Student: Log unlimited test runs so Faculty can view run history (non-evaluative)
  const handleLogRun = async (runEntry: Submission, sessionViolations: Violation[]) => {
    const normalizedRun: Submission = {
      ...runEntry,
      entryType: 'RUN',
    };
    setSubmissions((prev) => [normalizedRun, ...prev]);

    if (sessionViolations.length > 0) {
      setViolations((prev) => [...sessionViolations, ...prev]);
    }

    if (settings.googleSheetsUrl) {
      await SheetService.saveSubmission(
        settings.googleSheetsUrl,
        normalizedRun,
        sessionViolations
      ).catch(() => false);
    }
  };

  // Student: Submit code (strictly one-time per student per exercise)
  const handleSubmitCode = async (submission: Submission, sessionViolations: Violation[]) => {
    const cleanReg = (submission.regNo || '').trim().toUpperCase();
    const cleanEmail = (submission.studentEmail || '').trim().toLowerCase();
    const alreadySubmitted = submissions.some(
      (s) =>
        isOfficialSubmission(s) &&
        s.exerciseId === submission.exerciseId &&
        ((cleanReg && s.regNo.trim().toUpperCase() === cleanReg) ||
          (cleanEmail && s.studentEmail.trim().toLowerCase() === cleanEmail))
    );

    if (alreadySubmitted) {
      showToast('This program has already been submitted and is now read-only.', 'warn');
      return;
    }

    const officialSub: Submission = {
      ...submission,
      entryType: 'SUBMIT',
    };

    setSubmissions((prev) => [officialSub, ...prev]);

    if (sessionViolations.length > 0) {
      setViolations((prev) => [...sessionViolations, ...prev]);
    }

    setStudents((prev) =>
      prev.map((s) => {
        if (s.regNo === officialSub.regNo) {
          return {
            ...s,
            submissionsCount: (s.submissionsCount || 0) + 1,
            violationsCount: (s.violationsCount || 0) + sessionViolations.length,
          };
        }
        return s;
      })
    );

    showToast(
      `Submission recorded & locked! Status: ${officialSub.status} (${officialSub.score}/100).`,
      officialSub.score === 100 ? 'success' : 'warn'
    );

    // Sync submission and proctoring violations to configured database
    if (settings.googleSheetsUrl) {
      const synced = await SheetService.saveSubmission(
        settings.googleSheetsUrl,
        officialSub,
        sessionViolations
      );
      if (synced) {
        showToast(`Official submission & violations synced to ${dbLabel}!`);
      }
    }
  };

  const handleLogin = (user: User) => {
    let enrichedUser = user;

    if (user.role === 'STUDENT') {
      const cleanReg = (user.regNo || '').trim().toUpperCase();
      const cleanPersonalMail = (
        user.personalEmail ||
        getSavedPersonalEmail() ||
        ''
      )
        .trim()
        .toLowerCase();
      const cleanDev = (user.deviceId || getOrCreateDeviceId()).trim();

      const otherRegsSet = new Set<string>();
      loginAudit.forEach((a) => {
        const aReg = (a.regNo || '').trim().toUpperCase();
        if (!aReg || aReg === cleanReg) return;
        const aMail = (a.personalEmail || '').trim().toLowerCase();
        const aDev = (a.deviceId || '').trim();
        if ((cleanPersonalMail && aMail === cleanPersonalMail) || (cleanDev && cleanDev !== 'UNKNOWN' && aDev === cleanDev)) {
          otherRegsSet.add(aReg);
        }
      });
      submissions.forEach((s) => {
        const sReg = (s.regNo || '').trim().toUpperCase();
        if (!sReg || sReg === cleanReg) return;
        const sMail = (s.personalEmail || '').trim().toLowerCase();
        const sDev = (s.deviceId || '').trim();
        if ((cleanPersonalMail && sMail === cleanPersonalMail) || (cleanDev && cleanDev !== 'UNKNOWN' && sDev === cleanDev)) {
          otherRegsSet.add(sReg);
        }
      });

      const otherRegs = Array.from(otherRegsSet);
      const alertMsg =
        user.multiStudentAlert ||
        (otherRegs.length > 0
          ? `FLAGGED: Shared Mail ID / Device also used for RegNo(s): ${otherRegs.join(', ')}`
          : '');

      enrichedUser = {
        ...user,
        personalEmail: cleanPersonalMail,
        deviceId: cleanDev,
        multiStudentAlert: alertMsg,
      };

      const auditEntry: LoginAuditRecord = {
        id: 'LOGIN_LOC_' + Date.now(),
        timestamp: new Date().toISOString(),
        officialEmail: (user.email || '').trim().toLowerCase(),
        regNo: cleanReg || 'UNASSIGNED',
        studentName: user.name,
        personalEmail: cleanPersonalMail,
        deviceId: cleanDev,
        otherRegNos: otherRegs.join(', '),
        status: alertMsg ? 'FLAGGED: MULTI-STUDENT PROXY' : 'CLEAR',
      };

      setLoginAudit((prev) => [auditEntry, ...prev]);
    }

    setCurrentUser(enrichedUser);
    try {
      const key =
        enrichedUser.role === 'COORDINATOR'
          ? COORDINATOR_STORAGE_KEY
          : enrichedUser.role === 'FACULTY'
          ? FACULTY_STORAGE_KEY
          : STUDENT_STORAGE_KEY;
      localStorage.setItem(key, JSON.stringify(enrichedUser));
    } catch (e) {}

    if (enrichedUser.role === 'COORDINATOR') {
      setCurrentTab('coordinator');
      if (settings.googleSheetsUrl) {
        SheetService.fetchFaculty(settings.googleSheetsUrl).then((freshFaculty) => {
          if (freshFaculty !== null) setFaculty(freshFaculty);
        });
      }
      showToast(`Logged in to Course Coordinator Portal`);
    } else if (enrichedUser.role === 'FACULTY') {
      setCurrentTab('faculty');
      showToast(`Logged in as Faculty Admin: ${enrichedUser.name}`);
    } else {
      setCurrentTab('student');
      showToast(`Logged in as Student: ${enrichedUser.name} (${enrichedUser.regNo})`);
    }
  };

  const handleLogout = () => {
    try {
      const key =
        currentTab === 'coordinator'
          ? COORDINATOR_STORAGE_KEY
          : currentTab === 'faculty'
          ? FACULTY_STORAGE_KEY
          : STUDENT_STORAGE_KEY;
      localStorage.removeItem(key);
    } catch (e) {}
    setCurrentUser({
      role: currentTab === 'coordinator' ? 'COORDINATOR' : currentTab === 'faculty' ? 'FACULTY' : 'STUDENT',
      email: '',
      name: '',
      regNo: '',
      department: currentTab === 'coordinator' ? 'Course Administration' : 'Department of Computer Applications',
      verifiedViaSheet: false,
    });
    showToast('Signed out.');
  };

  const isAuthenticated = Boolean(currentUser.email && currentUser.verifiedViaSheet);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased selection:bg-indigo-600 selection:text-white">
      {/* Top Header with Portal Switcher - No Settings Modal trigger */}
      <Header
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        currentUser={currentUser}
        onOpenLogin={() => setIsAuthOpen(true)}
        onLogout={handleLogout}
        onOpenManual={() => setIsManualOpen(true)}
        settings={settings}
        activeViolationsCount={violations.filter((v) => v.severity === 'high').length}
      />

      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-5 duration-200">
          <div
            className={`px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 ${
              toastMessage.type === 'success'
                ? 'bg-white border-emerald-200 text-emerald-800'
                : 'bg-white border-amber-200 text-amber-800'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      {/* Main Workspace Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {currentTab === 'coordinator' ? (
          !isAuthenticated || currentUser.role !== 'COORDINATOR' ? (
            <CoordinatorAuthCard
              googleSheetsUrl={settings.googleSheetsUrl}
              onLoginSuccess={handleLogin}
            />
          ) : (
            <CoordinatorDashboard
              currentUser={currentUser}
              facultyList={faculty}
              googleSheetsUrl={settings.googleSheetsUrl}
              onSaveFaculty={handleSaveFaculty}
              onDeleteFaculty={handleDeleteFaculty}
              onRefreshFaculty={handleRefreshFaculty}
              onUpdateCoordinatorUser={handleUpdateCoordinatorUser}
            />
          )
        ) : !isAuthenticated ? (
          <AuthModal
            isOpen={true}
            inline={true}
            onClose={() => {}}
            currentUser={currentUser}
            onLogin={handleLogin}
            facultyList={faculty}
            studentsList={students}
            googleSheetsUrl={settings.googleSheetsUrl}
            portalRole={currentTab}
          />
        ) : (
          <>
            {currentTab === 'faculty' && (
              <FacultyDashboard
                currentUser={currentUser}
                exercises={exercises}
                submissions={submissions}
                violations={violations}
                students={students}
                evaluations={evaluations}
                loginAudit={loginAudit}
                examConfig={examConfig}
                rubricConfig={rubricConfig}
                onSaveExamConfig={handleSaveExamConfig}
                onSaveRubricConfig={handleSaveRubricConfig}
                onSaveExercise={handleSaveExercise}
                onDeleteExercise={handleDeleteExercise}
                onAddStudent={handleAddStudent}
                onSaveEvaluation={handleSaveEvaluation}
                onAutoEvaluateAll={handleAutoEvaluateAll}
                onRefreshExercises={handleRefreshFromSheets}
              />
            )}

            {currentTab === 'student' && (
              <StudentDashboard
                currentUser={currentUser}
                exercises={exercises}
                submissions={submissions}
                students={students}
                violations={violations}
                evaluations={evaluations}
                examConfig={examConfig}
                onSubmitCode={handleSubmitCode}
                onLogRun={handleLogRun}
                onSubmitLabRecord={handleSubmitLabRecord}
                settings={settings}
                isLoadingFromSheet={isInitialSheetSync}
              />
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white/90 py-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>MOBILE APPLICATION DEVELOPMENT Lab ACA31012 — Android Studio IDE &amp; Practical Lab Record System</div>
          <div className="flex items-center gap-4 text-[11px] text-slate-500">
            <span>Hindustan Institute of Technology and Science</span>
            <span>•</span>
            <span>Android SDK · XML / Java / Kotlin</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {isAuthOpen && currentTab === 'coordinator' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-lg">
            <button
              onClick={() => setIsAuthOpen(false)}
              className="absolute right-3 top-3 z-10 text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
            <CoordinatorAuthCard
              googleSheetsUrl={settings.googleSheetsUrl}
              onLoginSuccess={(u) => {
                setIsAuthOpen(false);
                handleLogin(u);
              }}
            />
          </div>
        </div>
      )}

      {currentTab !== 'coordinator' && (
        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          currentUser={currentUser}
          onLogin={handleLogin}
          facultyList={faculty}
          studentsList={students}
          googleSheetsUrl={settings.googleSheetsUrl}
          portalRole={currentTab}
        />
      )}

      <UserManualModal
        isOpen={isManualOpen}
        onClose={() => setIsManualOpen(false)}
        role={currentTab === 'coordinator' ? 'COORDINATOR' : currentTab === 'faculty' ? 'FACULTY' : 'STUDENT'}
      />
    </div>
  );
}
