-- ==============================================================================
-- MobileLabPro Supabase (PostgreSQL) Schema
-- Replaces all 11 Google Sheets tabs in apps_script/Code.gs
-- Run this once in Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- 1. Exercises (LAB & ESE Practical Questions)
CREATE TABLE IF NOT EXISTS public.exercises (
  exercise_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  open_time TEXT NOT NULL DEFAULT '',
  close_time TEXT NOT NULL DEFAULT '',
  public_input TEXT NOT NULL DEFAULT '',
  public_output TEXT NOT NULL DEFAULT '',
  private_input TEXT NOT NULL DEFAULT '',
  private_output TEXT NOT NULL DEFAULT '',
  starter_code TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Android UI & Events',
  difficulty TEXT NOT NULL DEFAULT 'Easy',
  assessment_type TEXT NOT NULL DEFAULT 'LAB' CHECK (assessment_type IN ('LAB', 'ESE')),
  aim TEXT NOT NULL DEFAULT '',
  algorithm TEXT NOT NULL DEFAULT '',
  section TEXT NOT NULL DEFAULT 'ALL',
  batch TEXT NOT NULL DEFAULT 'ALL',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exercises_section_batch ON public.exercises (section, batch);
CREATE INDEX IF NOT EXISTS idx_exercises_type ON public.exercises (assessment_type);

-- 2. Faculty (Course Handlers scoped by Section & Batch)
CREATE TABLE IF NOT EXISTS public.faculty (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Department of Computer Applications',
  section TEXT NOT NULL DEFAULT 'ALL',
  batch TEXT NOT NULL DEFAULT 'ALL',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Students (Enrolled Student Roster)
CREATE TABLE IF NOT EXISTS public.students (
  reg_no TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Department of Computer Applications',
  section TEXT NOT NULL DEFAULT 'A',
  batch TEXT NOT NULL DEFAULT 'A',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_section_batch ON public.students (section, batch);

-- 4. LoginAudit (Device ID & Personal Mail ID Anti-Proxy Audit)
CREATE TABLE IF NOT EXISTS public.login_audit (
  id BIGSERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  official_email TEXT NOT NULL,
  reg_no TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  personal_email TEXT NOT NULL DEFAULT '',
  device_id TEXT NOT NULL DEFAULT 'UNKNOWN',
  other_reg_nos TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'CLEAR'
);

CREATE INDEX IF NOT EXISTS idx_login_audit_reg_no ON public.login_audit (reg_no);
CREATE INDEX IF NOT EXISTS idx_login_audit_device_id ON public.login_audit (device_id);
CREATE INDEX IF NOT EXISTS idx_login_audit_personal_email ON public.login_audit (personal_email);

-- 5. Submissions (One-time SUBMIT per student+exercise + Unlimited RUN logs)
CREATE TABLE IF NOT EXISTS public.submissions (
  id BIGSERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  official_email TEXT NOT NULL,
  personal_email TEXT NOT NULL DEFAULT '',
  reg_no TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  exercise_id TEXT NOT NULL,
  exercise_title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING',
  score NUMERIC NOT NULL DEFAULT 0,
  device_id TEXT NOT NULL DEFAULT 'UNKNOWN',
  multi_student_flag TEXT NOT NULL DEFAULT 'CLEAR',
  source_code TEXT NOT NULL DEFAULT '',
  assessment_type TEXT NOT NULL DEFAULT 'LAB' CHECK (assessment_type IN ('LAB', 'ESE')),
  entry_type TEXT NOT NULL DEFAULT 'SUBMIT' CHECK (entry_type IN ('SUBMIT', 'RUN'))
);

CREATE INDEX IF NOT EXISTS idx_submissions_reg_ex ON public.submissions (reg_no, exercise_id);
CREATE INDEX IF NOT EXISTS idx_submissions_entry_type ON public.submissions (entry_type);
CREATE INDEX IF NOT EXISTS idx_submissions_device_id ON public.submissions (device_id);

-- Atomic database-level guarantee: only ONE official SUBMIT per student per exercise
CREATE UNIQUE INDEX IF NOT EXISTS uniq_official_submission_per_student_exercise
  ON public.submissions (reg_no, exercise_id)
  WHERE entry_type = 'SUBMIT';

-- 6. Violations (Proctoring / Fullscreen / Tab-Switch / Copy-Paste Logs)
CREATE TABLE IF NOT EXISTS public.violations (
  id BIGSERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  official_email TEXT NOT NULL,
  personal_email TEXT NOT NULL DEFAULT '',
  reg_no TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  exercise_id TEXT NOT NULL DEFAULT '',
  violation_type TEXT NOT NULL DEFAULT 'TAB_SWITCH',
  details TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  device_id TEXT NOT NULL DEFAULT 'UNKNOWN'
);

CREATE INDEX IF NOT EXISTS idx_violations_reg_no ON public.violations (reg_no);

-- 7. Evaluations (Lab Record & ESE Practical Rubric Evaluations)
CREATE TABLE IF NOT EXISTS public.evaluations (
  id BIGSERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  official_email TEXT NOT NULL,
  personal_email TEXT NOT NULL DEFAULT '',
  reg_no TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING_EVALUATION',
  concept_marks NUMERIC NOT NULL DEFAULT 0,
  naming_marks NUMERIC NOT NULL DEFAULT 0,
  documentation_marks NUMERIC NOT NULL DEFAULT 0,
  output_marks NUMERIC NOT NULL DEFAULT 0,
  total_marks NUMERIC NOT NULL DEFAULT 0,
  violations_count INTEGER NOT NULL DEFAULT 0,
  device_id TEXT NOT NULL DEFAULT 'UNKNOWN',
  multi_student_flag TEXT NOT NULL DEFAULT 'CLEAR',
  faculty_remarks TEXT NOT NULL DEFAULT '',
  evaluated_by TEXT NOT NULL DEFAULT '',
  assessment_type TEXT NOT NULL DEFAULT 'LAB' CHECK (assessment_type IN ('LAB', 'ESE')),
  rubric_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (reg_no, assessment_type)
);

-- 8. Drafts (Cross-device auto-saved student editor code)
CREATE TABLE IF NOT EXISTS public.drafts (
  id BIGSERIAL PRIMARY KEY,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  student_key TEXT NOT NULL,
  official_email TEXT NOT NULL DEFAULT '',
  reg_no TEXT NOT NULL DEFAULT '',
  exercise_id TEXT NOT NULL,
  draft_code TEXT NOT NULL DEFAULT '',
  UNIQUE (student_key, exercise_id)
);

CREATE INDEX IF NOT EXISTS idx_drafts_lookup ON public.drafts (student_key, reg_no, official_email);

-- 9. CoordinatorAuth (Course Coordinator Credentials & OTP Reset)
CREATE TABLE IF NOT EXISTS public.coordinator_auth (
  username TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  official_email TEXT NOT NULL DEFAULT '',
  must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  otp_code TEXT NOT NULL DEFAULT '',
  otp_expiry BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default coordinator ('coordinator' / 'Admin@123' SHA-256)
INSERT INTO public.coordinator_auth (username, password_hash, official_email, must_change_password)
VALUES (
  'coordinator',
  'e86f78a8a3caf0b60d8e74e5942aa6d86dc150cd3c03338aef25b7d2d7e3acc7',
  '',
  TRUE
)
ON CONFLICT (username) DO NOTHING;

-- 10. ExamConfig (LAB vs ESE Mode Flag & Title)
CREATE TABLE IF NOT EXISTS public.exam_config (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.exam_config (config_key, config_value, updated_by)
VALUES
  ('ESE_MODE', 'FALSE', 'System'),
  ('ESE_TITLE', 'End Semester Practical Examination', 'System')
ON CONFLICT (config_key) DO NOTHING;

-- 11. RubricTemplates (Dynamic LAB & ESE Rubric Criteria)
CREATE TABLE IF NOT EXISTS public.rubric_templates (
  id SERIAL PRIMARY KEY,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ('LAB', 'ESE')),
  criterion_id TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  max_marks NUMERIC NOT NULL DEFAULT 1,
  auto_rule TEXT NOT NULL DEFAULT 'MANUAL',
  display_order INTEGER NOT NULL DEFAULT 1,
  UNIQUE (assessment_type, criterion_id)
);

INSERT INTO public.rubric_templates (assessment_type, criterion_id, label, description, max_marks, auto_rule, display_order)
VALUES
  ('LAB', 'conceptImplemented', 'Concept Implemented', 'Correct Java/Kotlin logic, UI/Events, and control structures', 5, 'CODE_IMPLEMENTATION', 1),
  ('LAB', 'namingConventions', 'Naming Conventions', 'Standard camelCase variables and PascalCase classes', 1, 'DOCUMENTATION', 2),
  ('LAB', 'documentation', 'Documentation', 'Comments, Aim, and written algorithm / procedure', 1, 'DOCUMENTATION', 3),
  ('LAB', 'output', 'Output Accuracy', 'Public and hidden test case execution passes', 3, 'OUTPUT_TESTS', 4),
  ('ESE', 'algorithm', 'Algorithm & Problem Analysis', 'Logical approach, edge case handling, and class structure', 10, 'DOCUMENTATION', 1),
  ('ESE', 'implementation', 'Program Implementation', 'Android Java/Kotlin syntax, OOP design, and modular code quality', 20, 'CODE_IMPLEMENTATION', 2),
  ('ESE', 'execution', 'Execution & Test Output', 'Public and hidden private test case verification', 15, 'OUTPUT_TESTS', 3),
  ('ESE', 'viva', 'Viva-Voce & Explanation', 'Oral examination and code defense during practical exam', 5, 'MANUAL', 4)
ON CONFLICT (assessment_type, criterion_id) DO NOTHING;

-- ==============================================================================
-- Security: Enable Row Level Security on all tables
-- Node.js backend uses SUPABASE_SERVICE_ROLE_KEY (server-side only), keeping
-- private test cases, coordinator hashes, and grades completely inaccessible
-- to direct browser anon-key queries.
-- ==============================================================================
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coordinator_auth ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rubric_templates ENABLE ROW LEVEL SECURITY;

-- Grant full backend access to service_role (used by Render server-side only)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

-- Ensure public browser roles cannot read or modify tables directly
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
