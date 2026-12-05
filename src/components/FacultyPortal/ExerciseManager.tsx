import React, { useState } from 'react';
import { AssessmentType, Exercise } from '../../types';
import {
  Plus,
  Calendar,
  Clock,
  Play,
  FileCode,
  Eye,
  EyeOff,
  Code2,
  X,
  GraduationCap,
  FlaskConical,
  Trash2,
} from 'lucide-react';
import { AndroidRunnerService } from '../../services/androidRunner';

interface ExerciseManagerProps {
  exercises: Exercise[];
  onSaveExercise: (exercise: Exercise) => void;
  onDeleteExercise?: (id: string) => void;
}

export const ExerciseManager: React.FC<ExerciseManagerProps> = ({
  exercises,
  onSaveExercise,
  onDeleteExercise,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingEx, setEditingEx] = useState<Exercise | null>(null);
  const [typeFilter, setTypeFilter] = useState<'ALL' | AssessmentType>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [aim, setAim] = useState('');
  const [algorithm, setAlgorithm] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Android UI & Logic');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Easy');
  const [assessmentType, setAssessmentType] = useState<AssessmentType>('LAB');
  const [section, setSection] = useState('ALL');
  const [batch, setBatch] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [openTime, setOpenTime] = useState('');
  const [closeTime, setCloseTime] = useState('');
  const [publicInput, setPublicInput] = useState('');
  const [publicOutput, setPublicOutput] = useState('');
  const [privateInput, setPrivateInput] = useState('');
  const [privateOutput, setPrivateOutput] = useState('');
  const [starterCode, setStarterCode] = useState('');

  const [verifying, setVerifying] = useState(false);
  const [verifyLog, setVerifyLog] = useState<{ public: string; private: string } | null>(null);

  const loadBlankCustomTemplate = () => {
    setTitle('');
    setAim('To develop an Android application for ...');
    setAlgorithm(`Step 1: Start.
Step 2: Create a new Android Studio project with Empty Views Activity.
Step 3: Design the layout in activity_main.xml with the required UI components.
Step 4: Bind the views and implement the event handler in MainActivity.
Step 5: Build and verify the output on the Android Emulator.
Step 6: Stop.`);
    setDescription('');
    setCategory('Android UI & Events');
    setDifficulty('Easy');
    setPublicInput('');
    setPublicOutput('');
    setPrivateInput('');
    setPrivateOutput('');
    setStarterCode(`// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">

    <EditText
        android:id="@+id/etInput1"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Enter input" />

    <Button
        android:id="@+id/btnAction"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Run" />

    <TextView
        android:id="@+id/tvOutput"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Result" />
</LinearLayout>

// === FILE: MainActivity.java ===
package com.example.customapp;

import android.os.Bundle;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        EditText etInput1 = findViewById(R.id.etInput1);
        Button btnAction = findViewById(R.id.btnAction);
        TextView tvOutput = findViewById(R.id.tvOutput);

        btnAction.setOnClickListener(v -> {
            String val = etInput1.getText().toString();
            tvOutput.setText("Output: " + val);
        });
    }
}`);
  };

  const loadTwoNumberCalculatorTemplate = () => {
    setTitle('Simple Addition Calculator App');
    setAim('To develop an Android application to add two numbers using EditText, Button, and TextView.');
    setAlgorithm(`Step 1: Start.
Step 2: Design activity_main.xml with two numeric EditTexts (etNum1, etNum2), a Button (btnAdd), and a TextView (tvSum).
Step 3: In MainActivity.java, bind all views using findViewById().
Step 4: Read both integers on btnAdd click, compute their sum, and display "Sum: <result>" in tvSum.
Step 5: Run on Android Emulator and verify.`);
    setDescription(
      'Build an Android app with two EditTexts (etNum1, etNum2), a Button ("Add"), and a TextView (tvSum) that displays "Sum: <total>".'
    );
    setCategory('UI Controls & Arithmetic');
    setDifficulty('Easy');
    setPublicInput('15\n25');
    setPublicOutput('Sum: 40');
    setPrivateInput('100\n45');
    setPrivateOutput('Sum: 145');
    setStarterCode(`// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">
    <EditText android:id="@+id/etNum1" android:layout_width="match_parent" android:layout_height="wrap_content" android:hint="First Number" android:inputType="number" />
    <EditText android:id="@+id/etNum2" android:layout_width="match_parent" android:layout_height="wrap_content" android:hint="Second Number" android:inputType="number" />
    <Button android:id="@+id/btnAdd" android:layout_width="match_parent" android:layout_height="wrap_content" android:text="Add Numbers" />
    <TextView android:id="@+id/tvSum" android:layout_width="match_parent" android:layout_height="wrap_content" android:text="Sum: 0" />
</LinearLayout>

// === FILE: MainActivity.java ===
package com.example.addition;
import android.os.Bundle;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        EditText et1 = findViewById(R.id.etNum1);
        EditText et2 = findViewById(R.id.etNum2);
        Button btn = findViewById(R.id.btnAdd);
        TextView tv = findViewById(R.id.tvSum);

        btn.setOnClickListener(v -> {
            int a = Integer.parseInt(et1.getText().toString());
            int b = Integer.parseInt(et2.getText().toString());
            tv.setText("Sum: " + (a + b));
        });
    }
}`);
  };

  const loadTwoIntegersTemplate = () => {
    setTitle('Find Greatest of Three Numbers (Single Screen)');
    setAim('To develop an Android application to find the greatest among three numbers using GUI Components.');
    setAlgorithm(`Step 1: Start.
Step 2: Open a new Android Project and design activity_main.xml with t1, t2, t3 EditTexts, Find button, and res TextView.
Step 3: Implement compute(View view) in MainActivity.java.
Step 4: Run on Emulator and verify.`);
    setDescription(
      'Build an Android application in XML + Java that accepts three integers via EditText fields (t1, t2, t3) and displays the greatest number when the Find button is clicked.'
    );
    setCategory('Android UI & Core Logic');
    setDifficulty('Easy');
    setPublicInput('124\n236\n572');
    setPublicOutput('572');
    setPrivateInput('45\n89\n12');
    setPrivateOutput('89');
    setStarterCode(`// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">
    <EditText android:id="@+id/t1" android:layout_width="match_parent" android:layout_height="wrap_content" android:hint="Number 1" android:inputType="number" />
    <EditText android:id="@+id/t2" android:layout_width="match_parent" android:layout_height="wrap_content" android:hint="Number 2" android:inputType="number" />
    <EditText android:id="@+id/t3" android:layout_width="match_parent" android:layout_height="wrap_content" android:hint="Number 3" android:inputType="number" />
    <Button android:id="@+id/button" android:layout_width="match_parent" android:layout_height="wrap_content" android:text="Find" android:onClick="compute" />
    <TextView android:id="@+id/res" android:layout_width="match_parent" android:layout_height="wrap_content" />
</LinearLayout>

// === FILE: MainActivity.java ===
package com.example.greatest;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    EditText e1, e2, e3;
    TextView res;
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        e1 = findViewById(R.id.t1);
        e2 = findViewById(R.id.t2);
        e3 = findViewById(R.id.t3);
        res = findViewById(R.id.res);
    }
    public void compute(View view) {
        int n1 = Integer.parseInt(e1.getText().toString());
        int n2 = Integer.parseInt(e2.getText().toString());
        int n3 = Integer.parseInt(e3.getText().toString());
        int max = Math.max(n1, Math.max(n2, n3));
        res.setText(String.valueOf(max));
    }
}`);
  };

  const loadArraySumTemplate = () => {
    setTitle('RadioButton Selection & Toast Display App');
    setAim('To develop an Android application using RadioGroup, RadioButton, and Toast notifications.');
    setAlgorithm(`Step 1: Start.
Step 2: Design activity_main.xml with a RadioGroup and RadioButtons.
Step 3: Show the selected RadioButton text inside Toast.makeText() on button click.
Step 4: Run on Emulator.`);
    setDescription(
      'Design an Android UI with a RadioGroup containing BCA and BSC RadioButtons and display the selected option inside a Toast notification.'
    );
    setCategory('UI Controls & Notifications');
    setDifficulty('Easy');
    setPublicInput('BCA');
    setPublicOutput('Toast: BCA');
    setPrivateInput('BSC');
    setPrivateOutput('Toast: BSC');
    setStarterCode(`// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">
    <RadioGroup android:id="@+id/r" android:layout_width="match_parent" android:layout_height="wrap_content">
        <RadioButton android:id="@+id/r2" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="BSC" />
        <RadioButton android:id="@+id/r1" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="BCA" />
    </RadioGroup>
    <Button android:id="@+id/b1" android:layout_width="match_parent" android:layout_height="wrap_content" android:text="enter" />
</LinearLayout>

// === FILE: MainActivity.java ===
package com.example.radiotoast;
import android.os.Bundle;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    RadioGroup rg;
    Button b1;
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        rg = findViewById(R.id.r);
        b1 = findViewById(R.id.b1);
        b1.setOnClickListener(v -> {
            RadioButton selected = findViewById(rg.getCheckedRadioButtonId());
            if (selected != null) {
                Toast.makeText(this, selected.getText().toString(), Toast.LENGTH_SHORT).show();
            }
        });
    }
}`);
  };

  const appendFileHeaderSnippet = (fileName: string, body: string) => {
    setStarterCode((prev) => {
      const trimmed = prev.trimEnd();
      const snippet = `// === FILE: ${fileName} ===\n${body}`;
      return trimmed ? `${trimmed}\n\n${snippet}` : snippet;
    });
  };

  const openNewModal = (defaultType?: AssessmentType) => {
    setEditingEx(null);
    const targetType: AssessmentType = defaultType || (typeFilter === 'ESE' ? 'ESE' : 'LAB');
    setAssessmentType(targetType);
    setSection('ALL');
    setBatch('ALL');
    const now = new Date();
    const close = new Date(Date.now() + 3600000 * 24 * 30);
    setOpenTime(now.toISOString().slice(0, 16));
    setCloseTime(close.toISOString().slice(0, 16));
    loadBlankCustomTemplate();
    setVerifyLog(null);
    setShowModal(true);
  };

  const handleEdit = (ex: Exercise) => {
    setEditingEx(ex);
    setTitle(ex.title);
    setAim(ex.aim || '');
    setAlgorithm(ex.algorithm || '');
    setDescription(ex.description);
    setCategory(ex.category || 'Android UI & Logic');
    setDifficulty(ex.difficulty || 'Easy');
    setAssessmentType(ex.assessmentType === 'ESE' ? 'ESE' : 'LAB');
    setSection(ex.section || 'ALL');
    setBatch(ex.batch || 'ALL');
    setOpenTime(ex.openTime);
    setCloseTime(ex.closeTime);
    setPublicInput(ex.publicInput);
    setPublicOutput(ex.publicOutput);
    setPrivateInput(ex.privateInput);
    setPrivateOutput(ex.privateOutput);
    setStarterCode(ex.starterCode || '');
    setVerifyLog(null);
    setShowModal(true);
  };

  const handleVerifySolution = async () => {
    setVerifying(true);
    setVerifyLog(null);
    const pubRes = await AndroidRunnerService.execute(starterCode, publicInput, publicOutput);
    const privRes = await AndroidRunnerService.execute(starterCode, privateInput, privateOutput);
    setVerifyLog({
      public: pubRes.passed ? 'PASSED (100%)' : `FAILED (${pubRes.log || 'Wrong output'})`,
      private: privRes.passed ? 'PASSED (100%)' : `FAILED (${privRes.log || 'Wrong output'})`,
    });
    setVerifying(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !openTime || !closeTime) return;
    const prefix = assessmentType === 'ESE' ? 'ESE_' : 'EX_';
    const nextNum =
      assessmentType === 'LAB'
        ? exercises.filter((ex) => (ex.assessmentType || 'LAB') !== 'ESE').length + 1
        : exercises.filter((ex) => ex.assessmentType === 'ESE').length + 1;
    const generatedId = `${prefix}${nextNum}_${Date.now().toString().slice(-3)}`;

    const cleanSec = section.trim().toUpperCase() || 'ALL';
    const cleanBatch = batch.trim().toUpperCase() || 'ALL';

    const exerciseToSave: Exercise = {
      id: editingEx ? editingEx.id : generatedId,
      title,
      aim: aim.trim() || undefined,
      algorithm: algorithm.trim() || undefined,
      description,
      category,
      difficulty,
      assessmentType,
      section: cleanSec,
      batch: cleanBatch,
      openTime,
      closeTime,
      publicInput,
      publicOutput,
      privateInput,
      privateOutput,
      starterCode,
    };
    onSaveExercise(exerciseToSave);
    setShowModal(false);
  };

  const getStatusBadge = (openTimeStr: string, closeTimeStr: string) => {
    const now = Date.now();
    const open = new Date(openTimeStr).getTime();
    const close = new Date(closeTimeStr).getTime();
    if (now < open) {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          Scheduled
        </span>
      );
    }
    if (now > close) {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
          Closed
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
        Active Lab
      </span>
    );
  };

  const labCount = exercises.filter((e) => (e.assessmentType || 'LAB') !== 'ESE').length;
  const eseCount = exercises.filter((e) => e.assessmentType === 'ESE').length;
  const displayedExercises = exercises.filter((e) => {
    if (typeFilter !== 'ALL') {
      const t: AssessmentType = e.assessmentType === 'ESE' ? 'ESE' : 'LAB';
      if (t !== typeFilter) return false;
    }
    if (sectionFilter !== 'ALL') {
      const s = (e.section || 'ALL').trim().toUpperCase();
      if (s !== 'ALL' && s !== sectionFilter) return false;
    }
    if (batchFilter !== 'ALL') {
      const b = (e.batch || 'ALL').trim().toUpperCase();
      if (b !== 'ALL' && b !== batchFilter) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top action row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Experiments &amp; Question Bank (Custom + Lab Manual)
          </h2>
          <p className="text-xs text-slate-500">
            Add unlimited custom <strong>Lab Exercises (LAB)</strong> or <strong>ESE Practicals (ESE)</strong> with any Android XML + Java/Kotlin starter files, Aim, Algorithm, and Test Cases.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => openNewModal('LAB')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            Add New Experiment (LAB)
          </button>
          <button
            onClick={() => openNewModal('ESE')}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition"
          >
            <GraduationCap className="w-4 h-4" />
            Add ESE Question
          </button>
        </div>
      </div>

      {/* Assessment Type & Section/Batch Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              typeFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Experiments ({exercises.length})
          </button>
          <button
            onClick={() => setTypeFilter('LAB')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              typeFilter === 'LAB'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Lab Exercises ({labCount})
          </button>
          <button
            onClick={() => setTypeFilter('ESE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              typeFilter === 'ESE'
                ? 'bg-rose-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            ESE Practical Questions ({eseCount})
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <div className="flex items-center gap-1">
            <span>Section:</span>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Sections</option>
              <option value="A">Section A</option>
              <option value="B">Section B</option>
              <option value="C">Section C</option>
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span>Batch:</span>
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Batches</option>
              <option value="A">Batch A</option>
              <option value="B">Batch B</option>
            </select>
          </div>
        </div>
      </div>

      {/* Exercises List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {displayedExercises.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center col-span-full shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mx-auto mb-3">
              <FileCode className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              {typeFilter === 'ESE'
                ? 'No ESE Practical Questions Added Yet'
                : typeFilter === 'LAB'
                ? 'No Lab Exercises Scheduled Yet'
                : 'No Experiments Scheduled Yet'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
              Click below to create a custom Android Mobile Application experiment with XML/Java/Kotlin files and test cases.
            </p>
            <button
              onClick={() => openNewModal(typeFilter === 'ESE' ? 'ESE' : 'LAB')}
              className={`px-4 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-xs ${
                typeFilter === 'ESE' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Plus className="w-4 h-4" />
              {typeFilter === 'ESE' ? 'Add ESE Question' : 'Add Custom Experiment'}
            </button>
          </div>
        ) : (
          displayedExercises.map((ex) => {
            const isEse = ex.assessmentType === 'ESE';
            const isConfirmingDelete = confirmDeleteId === ex.id;
            return (
              <div
                key={ex.id}
                className={`bg-white border rounded-2xl p-5 hover:shadow-md transition flex flex-col justify-between shadow-xs ${
                  isEse ? 'border-rose-200 hover:border-rose-300' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded uppercase border ${
                            isEse
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-indigo-100 text-indigo-800 border-indigo-300'
                          }`}
                        >
                          {isEse ? 'ESE PRACTICAL' : 'LAB'}
                        </span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                          {ex.id}
                        </span>
                        <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-50 text-slate-700 border border-slate-200">
                          {ex.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            ex.difficulty === 'Easy'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ex.difficulty === 'Medium'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {ex.difficulty}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Sec: {ex.section || 'ALL'}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase bg-teal-50 text-teal-700 border border-teal-200">
                          Batch: {ex.batch || 'ALL'}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900">{ex.title}</h3>
                    </div>
                    <div>{getStatusBadge(ex.openTime, ex.closeTime)}</div>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 mb-4">{ex.aim || ex.description}</p>
                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 mb-4">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="truncate">
                        Open: {new Date(ex.openTime).toLocaleDateString()} {new Date(ex.openTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span className="truncate">
                        Close: {new Date(ex.closeTime).toLocaleDateString()} {new Date(ex.closeTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs mb-4">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-700 mb-1">
                        <Eye className="w-3.5 h-3.5" /> Public Case
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        In: {(ex.publicInput || '').replace(/\n/g, ' ')}
                      </div>
                      <div className="text-[11px] text-slate-800 font-mono truncate">
                        Exp: {(ex.publicOutput || '').replace(/\n/g, ' ')}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-700 mb-1">
                        <EyeOff className="w-3.5 h-3.5" /> Hidden Test Case
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        In: {(ex.privateInput || '').replace(/\n/g, ' ')}
                      </div>
                      <div className="text-[11px] text-slate-800 font-mono truncate">
                        Exp: {(ex.privateOutput || '').replace(/\n/g, ' ')}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  {onDeleteExercise ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (isConfirmingDelete) {
                          onDeleteExercise(ex.id);
                          setConfirmDeleteId(null);
                        } else {
                          setConfirmDeleteId(ex.id);
                          setTimeout(() => setConfirmDeleteId((cur) => (cur === ex.id ? null : cur)), 3500);
                        }
                      }}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1 transition ${
                        isConfirmingDelete
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white hover:bg-rose-50 text-rose-600 border-rose-200'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isConfirmingDelete ? 'Confirm Remove?' : 'Remove'}</span>
                    </button>
                  ) : (
                    <div />
                  )}
                  <button
                    onClick={() => handleEdit(ex)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition"
                  >
                    Edit &amp; Test Cases
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Experiment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl text-slate-900">
            <div className="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-200 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingEx
                    ? `Edit Experiment: ${editingEx.id}`
                    : assessmentType === 'ESE'
                    ? 'Add New ESE Practical Question'
                    : 'Add New Custom Lab Experiment'}
                </h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Assessment Type Switcher */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Assessment Type (Visibility Control)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Students see <strong>LAB</strong> during normal sessions and <strong>ESE</strong> only when ESE Mode is enabled.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAssessmentType('LAB')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                      assessmentType === 'LAB'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Lab Exercise
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssessmentType('ESE')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                      assessmentType === 'ESE'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    ESE Practical
                  </button>
                </div>
              </div>

              {/* Quick Starter Presets */}
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-900">
                  Quick Starter Templates:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={loadBlankCustomTemplate}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-900 text-white shadow-xs transition"
                  >
                    Blank Custom App
                  </button>
                  <button
                    type="button"
                    onClick={loadTwoNumberCalculatorTemplate}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
                  >
                    2-Number Calculator
                  </button>
                  <button
                    type="button"
                    onClick={loadTwoIntegersTemplate}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-200 shadow-xs transition"
                  >
                    Greatest of 3
                  </button>
                  <button
                    type="button"
                    onClick={loadArraySumTemplate}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-200 shadow-xs transition"
                  >
                    RadioButton + Toast
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Experiment Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. BMI Calculator App / Login Form / Spinner Demo"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Difficulty</label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as any)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Category / Topic</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Layouts, Intents, RecyclerView"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Target Section</label>
                  <div className="flex gap-2">
                    <select
                      value={['ALL', 'A', 'B', 'C'].includes(section) ? section : 'OTHER'}
                      onChange={(e) => {
                        if (e.target.value !== 'OTHER') {
                          setSection(e.target.value);
                        }
                      }}
                      className="bg-white border border-slate-300 rounded-lg px-2 py-2 text-sm text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">ALL (All Sections)</option>
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                      <option value="C">Section C</option>
                      <option value="OTHER">Custom...</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={section}
                      onChange={(e) => setSection(e.target.value.toUpperCase())}
                      placeholder="Section"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-sm uppercase font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Target Batch</label>
                  <div className="flex gap-2">
                    <select
                      value={['ALL', 'A', 'B'].includes(batch) ? batch : 'OTHER'}
                      onChange={(e) => {
                        if (e.target.value !== 'OTHER') {
                          setBatch(e.target.value);
                        }
                      }}
                      className="bg-white border border-slate-300 rounded-lg px-2 py-2 text-sm text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">ALL (All Batches)</option>
                      <option value="A">Batch A</option>
                      <option value="B">Batch B</option>
                      <option value="OTHER">Custom...</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={batch}
                      onChange={(e) => setBatch(e.target.value.toUpperCase())}
                      placeholder="Batch"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-sm uppercase font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Open Window (Start)</label>
                  <input
                    type="datetime-local"
                    required
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Close Window (End)</label>
                  <input
                    type="datetime-local"
                    required
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Aim & Problem Description */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Aim (Displayed in Lab Record PDF)
                  </label>
                  <textarea
                    rows={2}
                    value={aim}
                    onChange={(e) => setAim(e.target.value)}
                    placeholder="To develop an Android application to..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Problem Statement &amp; Requirements
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe required XML widget IDs, Java/Kotlin behavior, and output format..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Algorithm / Procedure Steps (Auto-loaded into Lab Record PDF)
                </label>
                <textarea
                  rows={3}
                  value={algorithm}
                  onChange={(e) => setAlgorithm(e.target.value)}
                  placeholder="Step 1: Start..."
                  className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Test Cases grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 uppercase tracking-wide">
                    <Eye className="w-3.5 h-3.5" /> Public Test Case (Visible to Student)
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">
                      Simulated Input (line-by-line for EditTexts, or widgetId=value)
                    </label>
                    <textarea
                      rows={2}
                      value={publicInput}
                      onChange={(e) => setPublicInput(e.target.value)}
                      className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg p-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">
                      Expected Output (TextView text or Toast: ...)
                    </label>
                    <textarea
                      rows={2}
                      value={publicOutput}
                      onChange={(e) => setPublicOutput(e.target.value)}
                      className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg p-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 uppercase tracking-wide">
                    <EyeOff className="w-3.5 h-3.5" /> Hidden Test Case (Evaluation Only)
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">Hidden Input</label>
                    <textarea
                      rows={2}
                      value={privateInput}
                      onChange={(e) => setPrivateInput(e.target.value)}
                      className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg p-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">Expected Hidden Output</label>
                    <textarea
                      rows={2}
                      value={privateOutput}
                      onChange={(e) => setPrivateOutput(e.target.value)}
                      className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg p-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Starter / Multi-file Android Project Code */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Starter Code / Multi-File Android Project (XML + Java/Kotlin)
                  </label>
                  <button
                    type="button"
                    onClick={handleVerifySolution}
                    disabled={verifying}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    {verifying ? 'Verifying...' : 'Test Solution on Both Cases'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500 font-medium">Append File:</span>
                  <button
                    type="button"
                    onClick={() =>
                      appendFileHeaderSnippet(
                        'MainActivity.kt',
                        'package com.example.customapp\nimport android.os.Bundle\nimport androidx.appcompat.app.AppCompatActivity\n\nclass MainActivity : AppCompatActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        super.onCreate(savedInstanceState)\n        setContentView(R.layout.activity_main)\n    }\n}'
                      )
                    }
                    className="px-2 py-0.5 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-mono"
                  >
                    + MainActivity.kt
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      appendFileHeaderSnippet(
                        'activity_second.xml',
                        '<?xml version="1.0" encoding="utf-8"?>\n<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"\n    android:layout_width="match_parent"\n    android:layout_height="match_parent"\n    android:orientation="vertical"\n    android:padding="16dp">\n    <TextView android:id="@+id/tvSecond" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="Second Screen" />\n</LinearLayout>'
                      )
                    }
                    className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-mono"
                  >
                    + activity_second.xml
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      appendFileHeaderSnippet(
                        'SecondActivity.kt',
                        'package com.example.customapp\nimport android.os.Bundle\nimport androidx.appcompat.app.AppCompatActivity\n\nclass SecondActivity : AppCompatActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        super.onCreate(savedInstanceState)\n        setContentView(R.layout.activity_second)\n    }\n}'
                      )
                    }
                    className="px-2 py-0.5 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-mono"
                  >
                    + SecondActivity.kt
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={starterCode}
                  onChange={(e) => setStarterCode(e.target.value)}
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg p-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {verifyLog && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="text-emerald-700 font-semibold">Public Test: {verifyLog.public}</div>
                  <div className="text-amber-700 font-semibold">Private Test: {verifyLog.private}</div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
                >
                  Save Experiment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
