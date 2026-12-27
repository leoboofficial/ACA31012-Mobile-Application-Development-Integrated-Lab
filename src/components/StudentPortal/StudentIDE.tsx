import React, { useState, useEffect, useRef } from 'react';
import { Exercise, Submission, Violation, User, SystemSettings, ExecutionResult } from '../../types';
import {
  Play,
  Send,
  RotateCcw,
  Maximize2,
  Minimize2,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Terminal,
  FileCode,
  Eye,
  Save,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  RefreshCw,
  Smartphone,
  Plus,
  X,
  Lock,
} from 'lucide-react';
import { AndroidRunnerService } from '../../services/androidRunner';
import { SheetService } from '../../services/sheetService';
import { getOrCreateDeviceId, getSavedPersonalEmail } from '../../utils/deviceAudit';
import { parseAndroidFiles, serializeAndroidFiles } from '../../utils/androidProject';
import { isOfficialSubmission } from '../../utils/submissionHelpers';
import { AndroidEmulator } from './AndroidEmulator';

interface StudentIDEProps {
  currentUser: User;
  exercises: Exercise[];
  submissions?: Submission[];
  onSubmitCode: (submission: Submission, localViolations: Violation[]) => void;
  onLogRun?: (runEntry: Submission, localViolations: Violation[]) => void;
  settings: SystemSettings;
  preselectedExerciseId?: string | null;
}

interface CachedExerciseResults {
  publicTestResult: ExecutionResult | null;
  privateTestResult: ExecutionResult | null;
  officialStatus: string | null;
  consoleOutput?: string;
  consoleIsError?: boolean;
}

const DEFAULT_STARTER_CODE = `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">

    <EditText
        android:id="@+id/t1"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Number 1"
        android:inputType="number" />

    <Button
        android:id="@+id/button"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Run" />

</LinearLayout>

// === FILE: MainActivity.java ===
package com.example.mobilelab;

import android.os.Bundle;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
    }
}`;

const getStarterCode = (ex?: Exercise): string =>
  ex?.starterCode && ex.starterCode.trim().length > 0 ? ex.starterCode : DEFAULT_STARTER_CODE;

export const StudentIDE: React.FC<StudentIDEProps> = ({
  currentUser,
  exercises,
  submissions = [],
  onSubmitCode,
  onLogRun,
  settings,
  preselectedExerciseId,
}) => {
  const now = Date.now();
  const activeExercises = exercises.filter((ex) => {
    const open = new Date(ex.openTime).getTime();
    const close = new Date(ex.closeTime).getTime();
    return now >= open && now <= close;
  });

  const studentDraftPrefix = (currentUser.regNo || currentUser.email || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');

  const getDraftStorageKey = (exId: string) => `javalab_draft_${studentDraftPrefix}_${exId}`;

  const readStoredDraft = (exId: string): { code: string; savedAt: string; updatedAtMs?: number } | null => {
    const key = getDraftStorageKey(exId);
    const tryParse = (raw: string | null) => {
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.code === 'string') {
        return {
          code: parsed.code,
          savedAt: String(parsed.savedAt || 'Saved'),
          updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : undefined,
        };
      }
      return null;
    };

    try {
      const fromLocal = tryParse(localStorage.getItem(key));
      if (fromLocal) return fromLocal;
    } catch {
      // Ignore storage read errors
    }
    try {
      const fromSession = tryParse(sessionStorage.getItem(key));
      if (fromSession) return fromSession;
    } catch {
      // Ignore sessionStorage read errors
    }
    return null;
  };

  const writeStoredDraft = (
    exId: string,
    draftCode: string
  ): { ok: boolean; savedAt: string } => {
    const savedAt = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const key = getDraftStorageKey(exId);
    const payload = JSON.stringify({
      code: draftCode,
      savedAt,
      updatedAtMs: Date.now(),
    });

    let localOk = false;
    try {
      localStorage.setItem(key, payload);
      localOk = localStorage.getItem(key) === payload;
    } catch {
      // Attempt to free bloated unused caches and retry once
      try {
        localStorage.removeItem('javalab_pro_evaluations');
        localStorage.removeItem('javalab_pro_login_audit');
        localStorage.setItem(key, payload);
        localOk = localStorage.getItem(key) === payload;
      } catch {
        localOk = false;
      }
    }

    let sessionOk = false;
    try {
      sessionStorage.setItem(key, payload);
      sessionOk = sessionStorage.getItem(key) === payload;
    } catch {
      sessionOk = false;
    }

    return { ok: localOk || sessionOk, savedAt };
  };

  const removeStoredDraft = (exId: string) => {
    const key = getDraftStorageKey(exId);
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  };

  const matchesCurrentStudent = (sub: Submission): boolean => {
    const subReg = (sub.regNo || '').trim().toUpperCase();
    const userReg = (currentUser.regNo || '').trim().toUpperCase();
    const subEmail = (sub.studentEmail || '').trim().toLowerCase();
    const userEmail = (currentUser.email || '').trim().toLowerCase();
    return Boolean((userReg && subReg === userReg) || (userEmail && subEmail === userEmail));
  };

  const getOfficialSubmissionForEx = (exId?: string): Submission | undefined => {
    if (!exId) return undefined;
    return submissions.find(
      (s) => isOfficialSubmission(s) && s.exerciseId === exId && matchesCurrentStudent(s)
    );
  };

  const initialEx =
    (preselectedExerciseId && exercises.find((e) => e.id === preselectedExerciseId)) ||
    activeExercises[0] ||
    exercises[0];
  const initialOfficialSub = getOfficialSubmissionForEx(initialEx?.id);

  const [selectedEx, setSelectedEx] = useState<Exercise | undefined>(initialEx);

  const [draftsByEx, setDraftsByEx] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    exercises.forEach((ex) => {
      const stored = readStoredDraft(ex.id);
      if (stored) {
        map[ex.id] = stored.code;
      }
    });
    return map;
  });

  const [savedTimeByEx, setSavedTimeByEx] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    exercises.forEach((ex) => {
      const stored = readStoredDraft(ex.id);
      if (stored) {
        map[ex.id] = stored.savedAt || 'Saved';
      }
    });
    return map;
  });

  const [resultsByEx, setResultsByEx] = useState<Record<string, CachedExerciseResults>>({});

  const [code, setCode] = useState<string>(() => {
    if (!initialEx) return '';
    if (initialOfficialSub?.code) return initialOfficialSub.code;
    const stored = readStoredDraft(initialEx.id);
    return stored ? stored.code : getStarterCode(initialEx);
  });

  const [isRunningPublic, setIsRunningPublic] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [publicTestResult, setPublicTestResult] = useState<ExecutionResult | null>(null);
  const [privateTestResult, setPrivateTestResult] = useState<ExecutionResult | null>(null);
  const [officialStatus, setOfficialStatus] = useState<string | null>(
    initialOfficialSub?.status ?? null
  );
  const [activeConsoleTab, setActiveConsoleTab] = useState<'tests' | 'output' | 'violations'>('tests');

  const [useCustomInput, setUseCustomInput] = useState(false);
  const [customInputText, setCustomInputText] = useState('');
  const [customOutputText, setCustomOutputText] = useState('');
  const [consoleIsError, setConsoleIsError] = useState(false);

  const [justSaved, setJustSaved] = useState<'cloud' | 'local' | false>(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSyncingCloudDrafts, setIsSyncingCloudDrafts] = useState(false);
  const [cloudSyncedByEx, setCloudSyncedByEx] = useState<Record<string, string>>({});
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [localViolations, setLocalViolations] = useState<Violation[]>([]);
  const [recentViolationWarning, setRecentViolationWarning] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [showEmulator, setShowEmulator] = useState(true);
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [newFileName, setNewFileName] = useState('');

  const latestCodeRef = useRef(code);
  latestCodeRef.current = code;
  const selectedExRef = useRef(selectedEx);
  selectedExRef.current = selectedEx;
  const draftsByExRef = useRef(draftsByEx);
  draftsByExRef.current = draftsByEx;
  const savedTimeByExRef = useRef(savedTimeByEx);
  savedTimeByExRef.current = savedTimeByEx;
  const hasUserEditedRef = useRef<Record<string, boolean>>({});
  const lastCloudCodeRef = useRef<Record<string, string>>({});

  // Sync a single exercise's code to Google Sheets Drafts tab (+ local cache mirror)
  const syncExerciseDraftToSheet = async (
    exId: string,
    draftCode: string,
    options?: { interactive?: boolean }
  ): Promise<boolean> => {
    const { ok: localOk, savedAt } = writeStoredDraft(exId, draftCode);
    if (localOk) {
      savedTimeByExRef.current = { ...savedTimeByExRef.current, [exId]: savedAt };
      setSavedTimeByEx((prev) => ({ ...prev, [exId]: savedAt }));
    }

    const sheetUrl = settings.googleSheetsUrl;
    if (!sheetUrl || !sheetUrl.startsWith('http') || (!currentUser.regNo && !currentUser.email)) {
      if (options?.interactive) {
        if (localOk) {
          setSaveErrorMsg('Saved locally (Database URL not configured).');
          setJustSaved('local');
          setTimeout(() => setJustSaved(false), 1800);
        } else {
          setSaveErrorMsg('Could not save draft: Database & browser storage unavailable.');
        }
      }
      return false;
    }

    if (options?.interactive) {
      setIsSavingDraft(true);
      setSaveErrorMsg(null);
    }

    const cloudRes = await SheetService.saveDraft(sheetUrl, {
      studentEmail: currentUser.email || '',
      regNo: currentUser.regNo || '',
      exerciseId: exId,
      code: draftCode,
    });

    if (options?.interactive) {
      setIsSavingDraft(false);
    }

    if (cloudRes.success) {
      lastCloudCodeRef.current[exId] = draftCode;
      const cloudTimeLabel = cloudRes.updatedAt
        ? new Date(cloudRes.updatedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : savedAt;
      savedTimeByExRef.current = { ...savedTimeByExRef.current, [exId]: cloudTimeLabel };
      setSavedTimeByEx((prev) => ({ ...prev, [exId]: cloudTimeLabel }));
      setCloudSyncedByEx((prev) => ({ ...prev, [exId]: cloudTimeLabel }));
      setSaveErrorMsg(null);
      if (options?.interactive) {
        setJustSaved('cloud');
        setTimeout(() => setJustSaved(false), 2000);
      }
      return true;
    }

    if (options?.interactive) {
      if (localOk) {
        setSaveErrorMsg(
          'Saved in browser only — unable to reach database for cloud draft sync.'
        );
        setJustSaved('local');
        setTimeout(() => setJustSaved(false), 1800);
      } else {
        setSaveErrorMsg('Could not save draft to database or browser storage.');
      }
    }
    return false;
  };

  // Hydrate local drafts whenever exercises or student identity changes, and keep selectedEx valid
  useEffect(() => {
    if (exercises.length === 0) {
      if (selectedExRef.current) {
        setSelectedEx(undefined);
      }
      if (latestCodeRef.current !== '') {
        setCode('');
        setActiveFileIndex(0);
      }
      return;
    }

    const hydratedDrafts: Record<string, string> = { ...draftsByExRef.current };
    const hydratedTimes: Record<string, string> = { ...savedTimeByExRef.current };
    let draftsChanged = false;
    let timesChanged = false;

    exercises.forEach((ex) => {
      const stored = readStoredDraft(ex.id);
      if (stored) {
        if (hydratedDrafts[ex.id] === undefined) {
          hydratedDrafts[ex.id] = stored.code;
          draftsChanged = true;
        }
        if (!hydratedTimes[ex.id]) {
          hydratedTimes[ex.id] = stored.savedAt || 'Saved';
          timesChanged = true;
        }
      }
    });

    if (draftsChanged) {
      draftsByExRef.current = hydratedDrafts;
      setDraftsByEx(hydratedDrafts);
    }
    if (timesChanged) {
      savedTimeByExRef.current = hydratedTimes;
      setSavedTimeByEx(hydratedTimes);
    }

    const curSelected = selectedExRef.current;
    if (curSelected) {
      const fresh = exercises.find((e) => e.id === curSelected.id);
      if (fresh) {
        if (fresh !== curSelected) {
          setSelectedEx(fresh);
        }
        const storedForCur = readStoredDraft(fresh.id);
        if (
          storedForCur &&
          !hasUserEditedRef.current[fresh.id] &&
          (latestCodeRef.current === '' ||
            latestCodeRef.current === DEFAULT_STARTER_CODE ||
            latestCodeRef.current === getStarterCode(fresh)) &&
          storedForCur.code !== latestCodeRef.current
        ) {
          setCode(storedForCur.code);
        } else if (!storedForCur && !hasUserEditedRef.current[fresh.id]) {
          const freshStarter = getStarterCode(fresh);
          if (latestCodeRef.current !== freshStarter) {
            setCode(freshStarter);
            setActiveFileIndex(0);
          }
        }
      } else {
        const fallback = activeExercises[0] || exercises[0];
        if (fallback) handleSelectExercise(fallback);
      }
    } else {
      const fallback = activeExercises[0] || exercises[0];
      if (fallback) handleSelectExercise(fallback);
    }
  }, [exercises, studentDraftPrefix]);

  // Fetch cross-device drafts from Google Sheet Drafts tab on login / IDE mount / manual sync
  const loadCloudDrafts = async () => {
    const sheetUrl = settings.googleSheetsUrl;
    if (!sheetUrl || !sheetUrl.startsWith('http') || exercises.length === 0) return;
    if (!currentUser.regNo && !currentUser.email) return;

    setIsSyncingCloudDrafts(true);
    const cloudDrafts = await SheetService.fetchDrafts(sheetUrl, currentUser.regNo, currentUser.email);
    setIsSyncingCloudDrafts(false);

    if (!cloudDrafts || cloudDrafts.length === 0) return;

    const nextDrafts = { ...draftsByExRef.current };
    const nextTimes = { ...savedTimeByExRef.current };
    const nextCloudSynced = { ...cloudSyncedByEx };
    let changed = false;

    cloudDrafts.forEach((cd) => {
      const ex = exercises.find((e) => e.id === cd.exerciseId);
      if (!ex) return;
      if (getOfficialSubmissionForEx(cd.exerciseId)) return;

      lastCloudCodeRef.current[cd.exerciseId] = cd.code;
      const local = readStoredDraft(cd.exerciseId);
      const parsedCloudMs = cd.updatedAt ? new Date(cd.updatedAt).getTime() : 0;
      const cloudTimeMs = !isNaN(parsedCloudMs) ? parsedCloudMs : 0;
      const localTimeMs = local?.updatedAtMs || 0;
      const cloudTimeLabel =
        cd.updatedAt && !isNaN(parsedCloudMs)
          ? new Date(parsedCloudMs).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          : 'Cloud';
      nextCloudSynced[cd.exerciseId] = cloudTimeLabel;

      const userEditedThisSession = Boolean(hasUserEditedRef.current[cd.exerciseId]);
      const shouldAdoptCloud =
        !userEditedThisSession && (!local || cloudTimeMs >= localTimeMs || localTimeMs === 0);

      if (shouldAdoptCloud && cd.code !== local?.code) {
        writeStoredDraft(cd.exerciseId, cd.code);
        nextDrafts[cd.exerciseId] = cd.code;
        nextTimes[cd.exerciseId] = cloudTimeLabel;
        changed = true;
        if (selectedExRef.current?.id === cd.exerciseId) {
          setCode(cd.code);
        }
      } else if (!nextTimes[cd.exerciseId] && cd.code) {
        nextDrafts[cd.exerciseId] = cd.code;
        nextTimes[cd.exerciseId] = cloudTimeLabel;
        changed = true;
      }
    });

    setCloudSyncedByEx(nextCloudSynced);
    if (changed) {
      draftsByExRef.current = nextDrafts;
      savedTimeByExRef.current = nextTimes;
      setDraftsByEx(nextDrafts);
      setSavedTimeByEx(nextTimes);
    }
  };

  useEffect(() => {
    loadCloudDrafts();
  }, [settings.googleSheetsUrl, currentUser.regNo, currentUser.email, exercises.length]);

  // Switch exercise when parent preselects one
  useEffect(() => {
    if (preselectedExerciseId) {
      const found = exercises.find((e) => e.id === preselectedExerciseId);
      if (found && found.id !== selectedEx?.id) {
        handleSelectExercise(found);
      }
    }
  }, [preselectedExerciseId, exercises]);

  const officialSubmission = getOfficialSubmissionForEx(selectedEx?.id);
  const isSubmittedReadOnly = Boolean(officialSubmission);

  // Sync editor to locked submitted code whenever official submissions load or active exercise changes
  useEffect(() => {
    if (!selectedEx) return;
    const sub = getOfficialSubmissionForEx(selectedEx.id);
    if (!sub) return;
    if (sub.code && sub.code !== latestCodeRef.current) {
      setCode(sub.code);
      draftsByExRef.current = { ...draftsByExRef.current, [selectedEx.id]: sub.code };
      setDraftsByEx((prev) => ({ ...prev, [selectedEx.id]: sub.code }));
    }
    setOfficialStatus(sub.status);
  }, [submissions, selectedEx?.id, currentUser.regNo, currentUser.email]);

  // Fast local auto-save (300ms) for instant tab/program toggle reliability
  useEffect(() => {
    if (!selectedEx || isSubmittedReadOnly) return;
    const exId = selectedEx.id;
    const starter = getStarterCode(selectedEx);
    const hasExistingDraft = Boolean(savedTimeByExRef.current[exId] || readStoredDraft(exId));

    if (code === starter && !hasExistingDraft) return;

    const timer = setTimeout(() => {
      const { ok, savedAt } = writeStoredDraft(exId, code);
      if (ok) {
        setSaveErrorMsg(null);
        savedTimeByExRef.current = { ...savedTimeByExRef.current, [exId]: savedAt };
        setSavedTimeByEx((prev) => ({ ...prev, [exId]: savedAt }));
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [code, selectedEx?.id, isSubmittedReadOnly]);

  // Background Google Sheet cloud auto-save after 5s of typing inactivity when modified from last cloud snapshot
  useEffect(() => {
    if (!selectedEx || isSubmittedReadOnly) return;
    const exId = selectedEx.id;
    if (!hasUserEditedRef.current[exId]) return;
    const starter = getStarterCode(selectedEx);
    const lastCloud = lastCloudCodeRef.current[exId];
    if (code === lastCloud || (code === starter && lastCloud === undefined)) return;

    const cloudTimer = setTimeout(() => {
      syncExerciseDraftToSheet(exId, latestCodeRef.current, { interactive: false });
    }, 5000);

    return () => clearTimeout(cloudTimer);
  }, [code, selectedEx?.id, isSubmittedReadOnly]);

  // Flush any pending unsaved code immediately on page refresh/hide/unmount (+ sendBeacon to Google Sheets)
  useEffect(() => {
    const flushCurrentDraft = () => {
      const cur = selectedExRef.current;
      if (!cur || getOfficialSubmissionForEx(cur.id)) return;
      const latest = latestCodeRef.current;
      const starter = getStarterCode(cur);
      const hadDraft = Boolean(savedTimeByExRef.current[cur.id] || readStoredDraft(cur.id));
      if (latest !== starter || hadDraft) {
        writeStoredDraft(cur.id, latest);
      }
      if (
        hasUserEditedRef.current[cur.id] &&
        latest !== lastCloudCodeRef.current[cur.id] &&
        (latest !== starter || lastCloudCodeRef.current[cur.id] !== undefined) &&
        settings.googleSheetsUrl &&
        settings.googleSheetsUrl.startsWith('http') &&
        (currentUser.regNo || currentUser.email)
      ) {
        try {
          SheetService.flushDraftOnUnload(settings.googleSheetsUrl, {
            studentEmail: currentUser.email || '',
            regNo: currentUser.regNo || '',
            exerciseId: cur.id,
            code: latest,
          });
          lastCloudCodeRef.current[cur.id] = latest;
        } catch {
          // Ignore unload flush errors
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentDraft();
      }
    };

    window.addEventListener('beforeunload', flushCurrentDraft);
    window.addEventListener('pagehide', flushCurrentDraft);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      flushCurrentDraft();
      window.removeEventListener('beforeunload', flushCurrentDraft);
      window.removeEventListener('pagehide', flushCurrentDraft);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [studentDraftPrefix, settings.googleSheetsUrl]);

  // Helper to switch between programs cleanly and sync modified code to Google Sheets in background
  const handleSelectExercise = (targetEx: Exercise) => {
    const current = selectedExRef.current;
    if (current && current.id !== targetEx.id && !getOfficialSubmissionForEx(current.id)) {
      const currentCode = latestCodeRef.current;
      const starter = getStarterCode(current);
      const hadDraft = Boolean(savedTimeByExRef.current[current.id] || readStoredDraft(current.id));

      draftsByExRef.current = { ...draftsByExRef.current, [current.id]: currentCode };
      setDraftsByEx(draftsByExRef.current);
      if (currentCode !== starter || hadDraft) {
        if (currentCode !== lastCloudCodeRef.current[current.id]) {
          syncExerciseDraftToSheet(current.id, currentCode, { interactive: false });
        } else {
          const { ok, savedAt } = writeStoredDraft(current.id, currentCode);
          if (ok) {
            savedTimeByExRef.current = { ...savedTimeByExRef.current, [current.id]: savedAt };
            setSavedTimeByEx(savedTimeByExRef.current);
          }
        }
      }
    }

    const targetOfficial = getOfficialSubmissionForEx(targetEx.id);
    const stored = readStoredDraft(targetEx.id);
    const nextCode =
      targetOfficial?.code ??
      draftsByExRef.current[targetEx.id] ??
      stored?.code ??
      getStarterCode(targetEx);
    const cachedResults = resultsByEx[targetEx.id];

    setSelectedEx(targetEx);
    setCode(nextCode);
    setActiveFileIndex(0);
    setPublicTestResult(cachedResults?.publicTestResult ?? null);
    setPrivateTestResult(cachedResults?.privateTestResult ?? null);
    setOfficialStatus(targetOfficial?.status ?? cachedResults?.officialStatus ?? null);
    setCustomOutputText(cachedResults?.consoleOutput ?? '');
    setConsoleIsError(Boolean(cachedResults?.consoleIsError));
    setConfirmReset(false);
    setSaveErrorMsg(null);
  };

  const handleCodeChange = (newCode: string) => {
    if (isSubmittedReadOnly) return;
    setCode(newCode);
    if (selectedEx) {
      hasUserEditedRef.current[selectedEx.id] = true;
      draftsByExRef.current = { ...draftsByExRef.current, [selectedEx.id]: newCode };
      setDraftsByEx((prev) => ({ ...prev, [selectedEx.id]: newCode }));
    }
  };

  const projectFiles = parseAndroidFiles(code);
  const safeFileIndex = Math.min(activeFileIndex, Math.max(0, projectFiles.length - 1));
  const activeFile = projectFiles[safeFileIndex] || projectFiles[0];

  const handleActiveFileContentChange = (nextFileContent: string) => {
    if (isSubmittedReadOnly) return;
    const updatedFiles = projectFiles.map((f, idx) =>
      idx === safeFileIndex ? { ...f, content: nextFileContent } : f
    );
    handleCodeChange(serializeAndroidFiles(updatedFiles));
  };

  const handleAddProjectFile = () => {
    if (isSubmittedReadOnly) return;
    const cleanName = newFileName.trim();
    if (!cleanName) return;
    if (projectFiles.some((f) => f.name.toLowerCase() === cleanName.toLowerCase())) {
      setShowNewFileInput(false);
      setNewFileName('');
      return;
    }
    const lower = cleanName.toLowerCase();
    const starterBody = lower.endsWith('.xml')
      ? `<?xml version="1.0" encoding="utf-8"?>\n<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"\n    android:layout_width="match_parent"\n    android:layout_height="match_parent"\n    android:orientation="vertical"\n    android:padding="16dp">\n</LinearLayout>`
      : lower.endsWith('.kt')
      ? `package com.example.mobilelab\n\nimport android.os.Bundle\nimport androidx.appcompat.app.AppCompatActivity\n\nclass ${cleanName.replace(/\.kt$/i, '')} : AppCompatActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        super.onCreate(savedInstanceState)\n    }\n}`
      : `package com.example.mobilelab;\n\nimport android.os.Bundle;\nimport androidx.appcompat.app.AppCompatActivity;\n\npublic class ${cleanName.replace(/\.java$/i, '')} extends AppCompatActivity {\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n    }\n}`;
    const lang = lower.endsWith('.xml') ? 'xml' : lower.endsWith('.kt') ? 'kotlin' : 'java';
    const nextFiles = [...projectFiles, { name: cleanName, language: lang as 'xml' | 'java' | 'kotlin', content: starterBody }];
    handleCodeChange(serializeAndroidFiles(nextFiles));
    setActiveFileIndex(nextFiles.length - 1);
    setNewFileName('');
    setShowNewFileInput(false);
  };

  const handleRemoveProjectFile = (idxToRemove: number) => {
    if (isSubmittedReadOnly || projectFiles.length <= 1) return;
    const nextFiles = projectFiles.filter((_, idx) => idx !== idxToRemove);
    handleCodeChange(serializeAndroidFiles(nextFiles));
    setActiveFileIndex((prev) => Math.max(0, Math.min(prev, nextFiles.length - 1)));
  };

  const handleManualSaveDraft = async () => {
    if (!selectedEx || isSubmittedReadOnly) return;
    const exId = selectedEx.id;
    const currentCode = latestCodeRef.current;

    draftsByExRef.current = { ...draftsByExRef.current, [exId]: currentCode };
    setDraftsByEx((prev) => ({ ...prev, [exId]: currentCode }));
    await syncExerciseDraftToSheet(exId, currentCode, { interactive: true });
  };

  useEffect(() => {
    const recordViolation = (type: Violation['type'], details: string, severity: 'low' | 'medium' | 'high' = 'medium') => {
      const newVio: Violation = {
        id: 'VIO_LOC_' + Date.now(),
        timestamp: new Date().toLocaleTimeString(),
        studentEmail: currentUser.email,
        personalEmail: currentUser.personalEmail || getSavedPersonalEmail() || '',
        deviceId: currentUser.deviceId || getOrCreateDeviceId(),
        regNo: currentUser.regNo || 'STUDENT',
        studentName: currentUser.name,
        exerciseId: selectedEx?.id || 'EX_GENERAL',
        exerciseTitle: selectedEx?.title || 'General Exam',
        type,
        details,
        severity,
      };
      setLocalViolations((prev) => [newVio, ...prev]);
      setRecentViolationWarning(`Anti-Cheating Triggered: ${type} - ${details}`);
      setActiveConsoleTab('violations');
      setTimeout(() => {
        setRecentViolationWarning(null);
      }, 5000);
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active && settings.enforceFullscreen) {
        recordViolation('FULLSCREEN_EXIT', 'Exited mandatory exam fullscreen mode', 'medium');
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [selectedEx, currentUser, settings]);

  const handleCodePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (isSubmittedReadOnly) {
      e.preventDefault();
      return;
    }
    if (settings.blockCopyPaste) {
      e.preventDefault();
      const pastedData = e.clipboardData.getData('text');
      const snippet = pastedData.slice(0, 30).replace(/\n/g, ' ');
      const newVio: Violation = {
        id: 'VIO_LOC_' + Date.now(),
        timestamp: new Date().toLocaleTimeString(),
        studentEmail: currentUser.email,
        personalEmail: currentUser.personalEmail || getSavedPersonalEmail() || '',
        deviceId: currentUser.deviceId || getOrCreateDeviceId(),
        regNo: currentUser.regNo || 'STUDENT',
        studentName: currentUser.name,
        exerciseId: selectedEx?.id || 'EX_GENERAL',
        exerciseTitle: selectedEx?.title || 'General Exam',
        type: 'PASTE',
        details: `Clipboard paste intercepted (${pastedData.length} chars: "${snippet}...")`,
        severity: 'high',
      };
      setLocalViolations((prev) => [newVio, ...prev]);
      setRecentViolationWarning('Paste Action Blocked: Direct code pasting is restricted during this lab assessment!');
      setActiveConsoleTab('violations');
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const handleRunPublic = async () => {
    if (selectedEx && !isSubmittedReadOnly) {
      const { ok, savedAt } = writeStoredDraft(selectedEx.id, latestCodeRef.current);
      if (ok) {
        savedTimeByExRef.current = { ...savedTimeByExRef.current, [selectedEx.id]: savedAt };
        setSavedTimeByEx((prev) => ({ ...prev, [selectedEx.id]: savedAt }));
      }
    }

    if (useCustomInput) {
      setIsRunningPublic(true);
      setActiveConsoleTab('output');
      const res = await AndroidRunnerService.execute(code, customInputText, '', {
        remoteUrl: settings.useBuiltinRunner ? undefined : settings.renderServiceUrl,
        apiSecret: settings.apiSecret,
        forceBuiltin: settings.useBuiltinRunner,
      });
      const outputMsg = res.isError ? res.log : res.actualOutput || res.log;
      setCustomOutputText(outputMsg);
      setConsoleIsError(Boolean(res.isError));
      if (selectedEx) {
        setResultsByEx((prev) => ({
          ...prev,
          [selectedEx.id]: {
            publicTestResult: prev[selectedEx.id]?.publicTestResult ?? publicTestResult,
            privateTestResult: prev[selectedEx.id]?.privateTestResult ?? privateTestResult,
            officialStatus: prev[selectedEx.id]?.officialStatus ?? officialStatus,
            consoleOutput: outputMsg,
            consoleIsError: Boolean(res.isError),
          },
        }));

        if (!isSubmittedReadOnly && onLogRun) {
          const runStatus: Submission['status'] = res.isTimeout
            ? 'RUN — TIME LIMIT EXCEEDED'
            : res.isError
            ? 'RUN — COMPILATION ERROR'
            : 'RUN — PASSED';
          onLogRun(
            {
              id: 'RUN_' + Date.now(),
              timestamp: new Date().toLocaleTimeString(),
              studentEmail: currentUser.email,
              personalEmail: currentUser.personalEmail || getSavedPersonalEmail() || '',
              deviceId: currentUser.deviceId || getOrCreateDeviceId(),
              multiStudentAlert: currentUser.multiStudentAlert || '',
              regNo: currentUser.regNo || '',
              studentName: currentUser.name,
              exerciseId: selectedEx.id,
              exerciseTitle: selectedEx.title,
              assessmentType: selectedEx.assessmentType || 'LAB',
              code,
              entryType: 'RUN',
              status: runStatus,
              publicPassed: !res.isError && !res.isTimeout,
              privatePassed: false,
              publicLog: `Custom Input Run:\n${outputMsg}`,
              privateLog: 'Run Attempt (Custom Input — View Only)',
              score: !res.isError && !res.isTimeout ? 100 : 0,
            },
            localViolations
          );
        }
      }
      setIsRunningPublic(false);
      return;
    }

    setIsRunningPublic(true);
    setActiveConsoleTab('tests');
    if (!selectedEx) {
      setIsRunningPublic(false);
      return;
    }

    const result = await AndroidRunnerService.execute(code, selectedEx.publicInput, selectedEx.publicOutput, {
      remoteUrl: settings.useBuiltinRunner ? undefined : settings.renderServiceUrl,
      apiSecret: settings.apiSecret,
      forceBuiltin: settings.useBuiltinRunner,
    });
    const consoleMsg = result.isError ? result.log : result.actualOutput || result.log;
    setPublicTestResult(result);
    setCustomOutputText(consoleMsg);
    setConsoleIsError(Boolean(result.isError));
    setResultsByEx((prev) => ({
      ...prev,
      [selectedEx.id]: {
        publicTestResult: result,
        privateTestResult: prev[selectedEx.id]?.privateTestResult ?? null,
        officialStatus: prev[selectedEx.id]?.officialStatus ?? officialStatus,
        consoleOutput: consoleMsg,
        consoleIsError: Boolean(result.isError),
      },
    }));

    if (!isSubmittedReadOnly && onLogRun) {
      const runStatus: Submission['status'] = result.isTimeout
        ? 'RUN — TIME LIMIT EXCEEDED'
        : result.isError
        ? 'RUN — COMPILATION ERROR'
        : result.passed
        ? 'RUN — PASSED'
        : 'RUN — FAILED';
      onLogRun(
        {
          id: 'RUN_' + Date.now(),
          timestamp: new Date().toLocaleTimeString(),
          studentEmail: currentUser.email,
          personalEmail: currentUser.personalEmail || getSavedPersonalEmail() || '',
          deviceId: currentUser.deviceId || getOrCreateDeviceId(),
          multiStudentAlert: currentUser.multiStudentAlert || '',
          regNo: currentUser.regNo || '',
          studentName: currentUser.name,
          exerciseId: selectedEx.id,
          exerciseTitle: selectedEx.title,
          assessmentType: selectedEx.assessmentType || 'LAB',
          code,
          entryType: 'RUN',
          status: runStatus,
          publicPassed: result.passed,
          privatePassed: false,
          publicLog: result.log,
          privateLog: 'Run Attempt (Public Tests Only — View Only)',
          score: result.passed ? 100 : 0,
        },
        localViolations
      );
    }

    setIsRunningPublic(false);
  };

  const handleSubmitCode = async () => {
    if (!selectedEx || isSubmittedReadOnly || isSubmitting) return;

    const { ok, savedAt } = writeStoredDraft(selectedEx.id, latestCodeRef.current);
    if (ok) {
      savedTimeByExRef.current = { ...savedTimeByExRef.current, [selectedEx.id]: savedAt };
      setSavedTimeByEx((prev) => ({ ...prev, [selectedEx.id]: savedAt }));
    }

    setIsSubmitting(true);
    setActiveConsoleTab('tests');

    const pubRes = await AndroidRunnerService.execute(code, selectedEx.publicInput, selectedEx.publicOutput, {
      remoteUrl: settings.useBuiltinRunner ? undefined : settings.renderServiceUrl,
      apiSecret: settings.apiSecret,
      forceBuiltin: settings.useBuiltinRunner,
    });

    const privRes = await AndroidRunnerService.execute(code, selectedEx.privateInput, selectedEx.privateOutput, {
      remoteUrl: settings.useBuiltinRunner ? undefined : settings.renderServiceUrl,
      apiSecret: settings.apiSecret,
      forceBuiltin: settings.useBuiltinRunner,
    });

    setPublicTestResult(pubRes);
    setPrivateTestResult(privRes);

    let status: Submission['status'] = 'FAILED';
    let score = 0;
    if (pubRes.passed && privRes.passed) {
      status = 'ALL TEST CASES PASSED';
      score = 100;
    } else if (pubRes.passed || privRes.passed) {
      status = 'PARTIAL PASS';
      score = 50;
    } else if (pubRes.isTimeout || privRes.isTimeout) {
      status = 'TIME LIMIT EXCEEDED';
      score = 0;
    } else if (pubRes.isError || privRes.isError) {
      status = 'COMPILATION ERROR';
      score = 0;
    }

    const consoleMsg = pubRes.isError ? pubRes.log : pubRes.actualOutput || pubRes.log;
    setOfficialStatus(status);
    setCustomOutputText(consoleMsg);
    setConsoleIsError(Boolean(pubRes.isError || privRes.isError));

    setResultsByEx((prev) => ({
      ...prev,
      [selectedEx.id]: {
        publicTestResult: pubRes,
        privateTestResult: privRes,
        officialStatus: status,
        consoleOutput: consoleMsg,
        consoleIsError: Boolean(pubRes.isError || privRes.isError),
      },
    }));

    const submissionPayload: Submission = {
      id: 'SUB_' + Date.now(),
      timestamp: new Date().toLocaleTimeString(),
      studentEmail: currentUser.email,
      personalEmail: currentUser.personalEmail || getSavedPersonalEmail() || '',
      deviceId: currentUser.deviceId || getOrCreateDeviceId(),
      multiStudentAlert: currentUser.multiStudentAlert || '',
      regNo: currentUser.regNo || '',
      studentName: currentUser.name,
      exerciseId: selectedEx.id,
      exerciseTitle: selectedEx.title,
      assessmentType: selectedEx.assessmentType || 'LAB',
      entryType: 'SUBMIT',
      code,
      status,
      publicPassed: pubRes.passed,
      privatePassed: privRes.passed,
      publicLog: pubRes.log,
      privateLog: privRes.log,
      score,
    };

    onSubmitCode(submissionPayload, localViolations);
    setIsSubmitting(false);
  };

  const handleResetBoilerplate = () => {
    if (isSubmittedReadOnly) return;
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    const starter = getStarterCode(selectedEx);
    setCode(starter);
    setConfirmReset(false);
    if (selectedEx) {
      const exId = selectedEx.id;
      hasUserEditedRef.current[exId] = false;
      delete lastCloudCodeRef.current[exId];
      removeStoredDraft(exId);
      draftsByExRef.current = { ...draftsByExRef.current, [exId]: starter };
      setDraftsByEx(draftsByExRef.current);
      const nextTimes = { ...savedTimeByExRef.current };
      delete nextTimes[exId];
      savedTimeByExRef.current = nextTimes;
      setSavedTimeByEx(nextTimes);
      setCloudSyncedByEx((prev) => {
        const copy = { ...prev };
        delete copy[exId];
        return copy;
      });
      setSaveErrorMsg(null);
      if (settings.googleSheetsUrl && (currentUser.regNo || currentUser.email)) {
        SheetService.deleteDraft(settings.googleSheetsUrl, {
          studentEmail: currentUser.email || '',
          regNo: currentUser.regNo || '',
          exerciseId: exId,
        });
      }
      setResultsByEx((prev) => {
        const copy = { ...prev };
        delete copy[exId];
        return copy;
      });
      setPublicTestResult(null);
      setPrivateTestResult(null);
      setOfficialStatus(null);
      setCustomOutputText('');
      setConsoleIsError(false);
    }
  };

  const currentIndex = selectedEx ? exercises.findIndex((e) => e.id === selectedEx.id) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < exercises.length - 1;

  const handlePrevExercise = () => {
    if (hasPrev) {
      handleSelectExercise(exercises[currentIndex - 1]);
    }
  };

  const handleNextExercise = () => {
    if (hasNext) {
      handleSelectExercise(exercises[currentIndex + 1]);
    }
  };

  const currentSavedTime = selectedEx ? savedTimeByEx[selectedEx.id] : undefined;

  return (
    <div className="space-y-4">
      {/* Proctoring HUD Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Proctoring Guard Active
          </div>
          <div className="text-xs text-slate-600 hidden sm:flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="text-slate-400 font-mono">Candidate:</span>
              <span className="font-semibold text-slate-900">{currentUser.name}</span>
              {currentUser.regNo && <span className="text-indigo-600 font-mono text-[11px]">({currentUser.regNo})</span>}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div
            onClick={() => setActiveConsoleTab('violations')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
              localViolations.length > 0
                ? 'bg-rose-50 text-rose-700 border border-rose-200 animate-pulse'
                : 'bg-slate-100 text-slate-600 border border-slate-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Violations Logged: {localViolations.length}</span>
          </div>

          <button
            onClick={toggleFullscreen}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition border ${
              isFullscreen
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Lock Fullscreen Exam'}</span>
          </button>
        </div>
      </div>

      {recentViolationWarning && (
        <div className="bg-rose-50 border border-rose-300 text-rose-800 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between shadow-lg animate-bounce">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{recentViolationWarning}</span>
          </div>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-rose-100 border border-rose-200 text-rose-800">
            Recorded in Violations Log
          </span>
        </div>
      )}

      {/* Main Grid: Left Exercise Selector & Description, Right IDE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Exercises & Spec */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <FileCode className="w-4 h-4 text-indigo-600" />
                Scheduled Questions ({exercises.length})
              </h3>
              <button
                type="button"
                onClick={loadCloudDrafts}
                disabled={isSyncingCloudDrafts}
                className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 disabled:opacity-50"
                title="Load latest saved drafts from database across devices"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncingCloudDrafts ? 'animate-spin' : ''}`} />
                <span>{isSyncingCloudDrafts ? 'Syncing DB...' : 'Sync DB Drafts'}</span>
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {exercises.length === 0 ? (
                <div className="text-center py-5 text-slate-400 text-xs">
                  No questions scheduled yet.
                </div>
              ) : (
                exercises.map((ex, idx) => {
                  const isSelected = selectedEx?.id === ex.id;
                  const exResult = resultsByEx[ex.id];
                  const exOfficial = getOfficialSubmissionForEx(ex.id);
                  const hasDraft = Boolean(savedTimeByEx[ex.id]);
                  const isPassed =
                    exOfficial?.status === 'ALL TEST CASES PASSED' ||
                    exResult?.officialStatus === 'ALL TEST CASES PASSED' ||
                    exResult?.publicTestResult?.passed;
                  return (
                    <button
                      key={ex.id}
                      onClick={() => handleSelectExercise(ex)}
                      className={`w-full text-left p-2.5 rounded-xl border transition flex items-center justify-between ${
                        isSelected
                          ? 'bg-indigo-50 border-indigo-400 text-indigo-950 font-bold shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <div className="truncate mr-2">
                        <div className="text-xs font-bold truncate flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-indigo-600">Q{idx + 1}.</span>
                          <span className="truncate">{ex.title}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono flex items-center gap-2">
                          <span>{ex.id} · {ex.category}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {exOfficial ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> SUBMITTED
                          </span>
                        ) : isPassed ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            RUN PASS
                          </span>
                        ) : hasDraft ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                            SAVED
                          </span>
                        ) : null}
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            ex.difficulty === 'Easy'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ex.difficulty === 'Medium'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {ex.difficulty}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {!selectedEx ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2 shadow-xs">
              <FileCode className="w-8 h-8 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-900">No Exercise Selected</h4>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs text-indigo-600 font-bold">{selectedEx.id}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-xs text-slate-500">{selectedEx.category}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">{selectedEx.title}</h2>
              </div>
              <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {selectedEx.description}
              </div>
              {/* Sample Public Test Case */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5 text-emerald-700">
                    <Eye className="w-3.5 h-3.5" /> Sample Test Case (Public)
                  </span>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 font-mono text-xs space-y-2">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block font-sans">Input:</span>
                    <pre className="text-slate-800 text-[11px] whitespace-pre-wrap">{selectedEx.publicInput}</pre>
                  </div>
                  <div className="border-t border-slate-200 pt-2">
                    <span className="text-[10px] text-slate-500 uppercase block font-sans">Expected Output:</span>
                    <pre className="text-emerald-700 font-bold text-[11px] whitespace-pre-wrap">{selectedEx.publicOutput}</pre>
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" /> Closes:
                </span>
                <span className="font-mono text-slate-700">
                  {new Date(selectedEx.closeTime).toLocaleDateString()} {new Date(selectedEx.closeTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Code Editor & Console */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedEx ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs flex flex-col items-center justify-center min-h-[340px] space-y-2.5">
              <FileCode className="w-10 h-10 text-slate-300" />
              <h3 className="text-sm font-bold text-slate-800">
                {exercises.length === 0 ? 'No Exercises Available Yet' : 'No Exercise Selected'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm">
                {exercises.length === 0
                  ? 'Scheduled questions assigned by your faculty will appear here once published.'
                  : 'Select an exercise from the list on the left to start coding.'}
              </p>
            </div>
          ) : (
            <>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col">
            {/* Program Toggle & Switcher Bar */}
            {exercises.length > 0 && (
              <div className="bg-slate-100/80 px-4 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                    Program:
                  </span>
                  <select
                    value={selectedEx?.id || ''}
                    onChange={(e) => {
                      const next = exercises.find((ex) => ex.id === e.target.value);
                      if (next) handleSelectExercise(next);
                    }}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500 max-w-xs truncate"
                  >
                    {exercises.map((ex, idx) => {
                      const isSub = Boolean(getOfficialSubmissionForEx(ex.id));
                      return (
                        <option key={ex.id} value={ex.id}>
                          Q{idx + 1}: {ex.title} ({ex.id})
                          {isSub ? ' [Submitted - Read Only]' : savedTimeByEx[ex.id] ? ' [Saved]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevExercise}
                    disabled={!hasPrev}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="text-[11px] font-mono font-semibold text-slate-600 px-2">
                    {currentIndex >= 0 ? `${currentIndex + 1} / ${exercises.length}` : `0 / ${exercises.length}`}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextExercise}
                    disabled={!hasNext}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Editor Toolbar */}
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-mono font-semibold text-slate-800 flex items-center gap-1.5">
                  <FileCode className="w-4 h-4 text-emerald-600" />
                  {activeFile?.name || 'activity_main.xml'}
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  Android SDK · XML / Java / Kotlin
                </span>
                {currentSavedTime && (
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                    <Cloud className="w-3 h-3" />
                    <span>
                      {selectedEx && cloudSyncedByEx[selectedEx.id]
                        ? `DB Saved ${cloudSyncedByEx[selectedEx.id]}`
                        : `Saved ${currentSavedTime}`}
                    </span>
                  </span>
                )}
                {saveErrorMsg && (
                  <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-medium">
                    {saveErrorMsg}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmulator((v) => !v)}
                  className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition border flex items-center gap-1 ${
                    showEmulator
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                      : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900'
                  }`}
                  title="Show or hide Live Android Emulator preview"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{showEmulator ? 'Emulator: ON' : 'Emulator: OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleManualSaveDraft}
                  disabled={!selectedEx || isSavingDraft || isSubmittedReadOnly}
                  className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition border flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed ${
                    justSaved === 'cloud'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : justSaved === 'local'
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                  title={
                    isSubmittedReadOnly
                      ? 'Submission locked — code is read-only'
                      : 'Save current code draft to database so you can resume from any college or home computer'
                  }
                >
                  {isSavingDraft ? (
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
                  ) : justSaved ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Save className="w-3.5 h-3.5 text-indigo-600" />
                  )}
                  <span>
                    {isSavingDraft
                      ? 'Saving...'
                      : justSaved === 'cloud'
                      ? 'Saved to DB!'
                      : justSaved === 'local'
                      ? 'Saved Locally'
                      : 'Save Draft'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setUseCustomInput(!useCustomInput)}
                  className={`px-2.5 py-1 text-xs rounded-lg font-medium transition border ${
                    useCustomInput
                      ? 'bg-amber-50 text-amber-800 border-amber-300 font-semibold'
                      : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900'
                  }`}
                >
                  Custom Input: {useCustomInput ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={handleResetBoilerplate}
                  disabled={isSubmittedReadOnly}
                  className={`px-2.5 py-1 text-xs rounded-lg transition flex items-center gap-1 border disabled:opacity-40 disabled:cursor-not-allowed ${
                    confirmReset
                      ? 'bg-rose-50 text-rose-700 border-rose-300 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                  title={isSubmittedReadOnly ? 'Locked after final submission' : 'Reset all project files to starter boilerplate'}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{confirmReset ? 'Confirm Reset?' : 'Reset'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunPublic}
                  disabled={isRunningPublic || isSubmitting}
                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 border border-slate-300 transition shadow-xs disabled:opacity-50"
                >
                  <Play className={`w-3.5 h-3.5 text-emerald-600 ${isRunningPublic ? 'animate-spin' : ''}`} />
                  <span>{isRunningPublic ? 'Running...' : 'Run Public Tests'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSubmitCode}
                  disabled={isSubmitting || isRunningPublic || isSubmittedReadOnly}
                  className={`px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition ${
                    isSubmittedReadOnly
                      ? 'bg-slate-200 text-slate-600 border border-slate-300 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50'
                  }`}
                  title={
                    isSubmittedReadOnly
                      ? 'Submitted once — further edits and re-submissions are locked'
                      : 'Submit your final code once for faculty evaluation (locks editor read-only)'
                  }
                >
                  {isSubmittedReadOnly ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Submitted (Read-Only)</span>
                    </>
                  ) : (
                    <>
                      <Send className={`w-3.5 h-3.5 ${isSubmitting ? 'animate-pulse' : ''}`} />
                      <span>{isSubmitting ? 'Evaluating...' : 'Submit Code'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isSubmittedReadOnly && officialSubmission && (
              <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <div className="flex items-center gap-2 font-semibold">
                  <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    Official Submission Locked ({officialSubmission.status} • Score: {officialSubmission.score}/100) — Code is now Read-Only and queued for faculty evaluation.
                  </span>
                </div>
                <span className="text-[11px] font-mono text-emerald-700">
                  Submitted: {officialSubmission.timestamp}
                </span>
              </div>
            )}

            {/* Android Studio Multi-File Tabs */}
            <div className="bg-slate-100 border-b border-slate-200 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
              {projectFiles.map((file, idx) => {
                const isActive = idx === safeFileIndex;
                const badgeColor =
                  file.language === 'xml'
                    ? 'text-amber-700 bg-amber-100'
                    : file.language === 'kotlin'
                    ? 'text-purple-700 bg-purple-100'
                    : 'text-orange-700 bg-orange-100';
                return (
                  <div
                    key={`${file.name}_${idx}`}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 shrink-0 border transition ${
                      isActive
                        ? 'bg-white text-slate-900 font-bold border-slate-300 shadow-2xs'
                        : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-200/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFileIndex(idx)}
                      className="flex items-center gap-1.5"
                    >
                      <span className={`text-[9px] font-bold uppercase px-1 rounded ${badgeColor}`}>
                        {file.language === 'xml' ? 'XML' : file.language === 'kotlin' ? 'KT' : 'JAVA'}
                      </span>
                      <span>{file.name}</span>
                    </button>
                    {!isSubmittedReadOnly && projectFiles.length > 1 && idx > 0 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveProjectFile(idx)}
                        className="text-slate-400 hover:text-rose-600 ml-0.5"
                        title={`Close ${file.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              {!isSubmittedReadOnly && (showNewFileInput ? (
                <div className="flex items-center gap-1 shrink-0 ml-1">
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddProjectFile();
                      }
                      if (e.key === 'Escape') {
                        setShowNewFileInput(false);
                        setNewFileName('');
                      }
                    }}
                    placeholder="e.g. SecondActivity.kt"
                    autoFocus
                    className="w-36 bg-white border border-indigo-300 rounded px-2 py-0.5 text-xs font-mono text-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddProjectFile}
                    className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-semibold"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewFileInput(false);
                      setNewFileName('');
                    }}
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewFileInput(true)}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100/70 flex items-center gap-1 shrink-0 transition ml-1"
                  title="Add a new XML layout, Java, or Kotlin file"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add File</span>
                </button>
              ))}
            </div>

            {/* Split Editor + Live Android Emulator */}
            <div className={`grid grid-cols-1 ${showEmulator ? 'xl:grid-cols-12' : ''}`}>
              <div className={`${showEmulator ? 'xl:col-span-7 border-b xl:border-b-0 xl:border-r border-slate-200' : ''} relative bg-slate-50/50 font-mono text-xs`}>
                <textarea
                  value={activeFile?.content ?? code}
                  onChange={(e) => handleActiveFileContentChange(e.target.value)}
                  onPaste={handleCodePaste}
                  readOnly={isSubmittedReadOnly}
                  rows={22}
                  spellCheck={false}
                  placeholder="Edit active Android XML layout or Java/Kotlin Activity/Fragment code..."
                  className={`w-full h-full min-h-[420px] p-4 font-mono text-xs leading-relaxed focus:outline-none resize-y selection:bg-indigo-600 selection:text-white border-none transition ${
                    isSubmittedReadOnly
                      ? 'bg-slate-100/90 text-slate-700 cursor-not-allowed'
                      : 'bg-slate-50/30 focus:bg-white text-slate-900'
                  }`}
                  style={{ tabSize: 4 }}
                />
              </div>

              {showEmulator && (
                <div className="xl:col-span-5 p-3 bg-slate-100/70 flex flex-col justify-start">
                  <AndroidEmulator
                    code={code}
                    exerciseId={selectedEx?.id}
                    exerciseTitle={selectedEx?.title}
                  />
                </div>
              )}
            </div>

            {useCustomInput && (
              <div className="border-t border-slate-200 bg-amber-50/40 p-3 space-y-2">
                <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                  Custom Test Case Input (Line-by-Line):
                </div>
                <textarea
                  rows={2}
                  value={customInputText}
                  onChange={(e) => setCustomInputText(e.target.value)}
                  placeholder="Enter simulated test inputs line-by-line (e.g. 124 / 236 / 572, BCA, or BACK)..."
                  className="w-full bg-white border border-amber-200 rounded-lg p-2 font-mono text-xs text-slate-900 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Test Execution & Output Results Console */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveConsoleTab('tests')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    activeConsoleTab === 'tests'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Test Cases Evaluation</span>
                </button>
                <button
                  onClick={() => setActiveConsoleTab('output')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    activeConsoleTab === 'output'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Execution Console</span>
                </button>
                <button
                  onClick={() => setActiveConsoleTab('violations')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    activeConsoleTab === 'violations'
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                  <span>Proctoring Audit ({localViolations.length})</span>
                </button>
              </div>
              {officialStatus && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">Official Result:</span>
                  <span
                    className={`text-xs font-black px-2.5 py-0.5 rounded-md ${
                      officialStatus === 'ALL TEST CASES PASSED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : officialStatus === 'PARTIAL PASS'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {officialStatus}
                  </span>
                </div>
              )}
            </div>

            {/* Tab 1: Test Cases */}
            {activeConsoleTab === 'tests' && (
              <div className="p-4 space-y-3">
                {!publicTestResult && !privateTestResult ? (
                  <div className="text-center py-6 text-slate-400 text-xs">
                    Click <strong className="text-slate-700">"Run Public Tests"</strong> to test sample cases, or <strong className="text-slate-700">"Submit Code"</strong> to evaluate all test cases.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {publicTestResult && (
                      <div
                        className={`p-3.5 rounded-xl border ${
                          publicTestResult.passed
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : 'bg-rose-50/70 border-rose-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            {publicTestResult.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600" />
                            )}
                            Public Test Case #1
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                              publicTestResult.passed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {publicTestResult.passed
                              ? 'PASSED'
                              : publicTestResult.isTimeout
                              ? 'TIMEOUT'
                              : publicTestResult.isError
                              ? 'ERROR'
                              : 'FAILED'}
                          </span>
                        </div>
                        <div className="space-y-2 text-[11px] font-mono">
                          {(publicTestResult.isError || (!publicTestResult.passed && !publicTestResult.actualOutput && publicTestResult.log)) && (
                            <div className="bg-slate-900 text-rose-300 rounded-lg p-2.5 border border-rose-300 overflow-x-auto">
                              <div className="text-[10px] uppercase tracking-wider text-rose-400 font-sans font-bold mb-1">
                                Compilation / Runtime Error Details:
                              </div>
                              <pre className="whitespace-pre-wrap break-words leading-relaxed">{publicTestResult.log}</pre>
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-sans block mb-0.5">Expected Output:</span>
                            <pre className="bg-white/80 border border-slate-200 rounded-lg p-2 text-slate-900 font-semibold whitespace-pre-wrap break-words">
                              {publicTestResult.expectedOutput || '(Empty)'}
                            </pre>
                          </div>
                          {(!publicTestResult.isError || publicTestResult.actualOutput) && (
                            <div>
                              <span className="text-[10px] text-slate-500 uppercase font-sans block mb-0.5">Your Output:</span>
                              <pre
                                className={`bg-white/80 border rounded-lg p-2 font-semibold whitespace-pre-wrap break-words ${
                                  publicTestResult.passed
                                    ? 'border-emerald-200 text-emerald-700'
                                    : 'border-rose-200 text-rose-700'
                                }`}
                              >
                                {publicTestResult.actualOutput ? publicTestResult.actualOutput : '(No output printed)'}
                              </pre>
                            </div>
                          )}
                          {publicTestResult.executionTimeMs !== undefined && (
                            <div className="text-[10px] text-slate-500 font-sans">
                              Execution time: {publicTestResult.executionTimeMs} ms
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {privateTestResult && (
                      <div
                        className={`p-3.5 rounded-xl border ${
                          privateTestResult.passed
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : 'bg-rose-50/70 border-rose-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            {privateTestResult.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600" />
                            )}
                            Hidden Grading Test Case #2
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                              privateTestResult.passed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {privateTestResult.passed
                              ? 'PASSED'
                              : privateTestResult.isTimeout
                              ? 'TIMEOUT'
                              : privateTestResult.isError
                              ? 'ERROR'
                              : 'FAILED'}
                          </span>
                        </div>
                        <div className="space-y-2 text-[11px] font-mono">
                          <div className="text-slate-600">
                            Hidden Evaluation Result:{' '}
                            <span className={privateTestResult.passed ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                              {privateTestResult.passed
                                ? 'All constraints satisfied'
                                : privateTestResult.isTimeout
                                ? 'Time limit exceeded'
                                : privateTestResult.isError
                                ? 'Compilation / Runtime Error'
                                : 'Output mismatch'}
                            </span>
                          </div>
                          {privateTestResult.isError && privateTestResult.log && (
                            <div className="bg-slate-900 text-rose-300 rounded-lg p-2.5 border border-rose-300 overflow-x-auto">
                              <pre className="whitespace-pre-wrap break-words leading-relaxed">{privateTestResult.log}</pre>
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500 font-sans">
                            Private inputs remain hidden to ensure grading integrity.
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Console Output */}
            {activeConsoleTab === 'output' && (
              <div className={`p-4 bg-slate-900 font-mono text-xs min-h-28 ${consoleIsError ? 'text-rose-300' : 'text-emerald-400'}`}>
                {customOutputText ? (
                  <pre className="whitespace-pre-wrap break-words">{customOutputText}</pre>
                ) : (
                  <div className="text-slate-500">
                    Console output or compiler errors will appear here after running your code.
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Local Proctoring Violations */}
            {activeConsoleTab === 'violations' && (
              <div className="p-4 space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>Proctoring Incidents Logged This Session:</span>
                  <span className="text-[11px] text-slate-500">
                    Will be synced to database upon submission
                  </span>
                </div>
                {localViolations.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>Clean session! No clipboard paste or fullscreen exits recorded.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {localViolations.map((v) => (
                      <div
                        key={v.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span className="font-semibold text-rose-700 font-mono">[{v.type}]</span>
                          <span className="text-slate-700">{v.details}</span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono">{v.timestamp}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

