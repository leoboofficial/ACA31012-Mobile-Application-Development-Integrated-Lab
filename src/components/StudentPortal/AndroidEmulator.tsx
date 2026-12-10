import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  Calendar,
  Camera,
  ChevronLeft,
  Circle,
  Download,
  MoreVertical,
  RotateCcw,
  RotateCw,
  Signal,
  Smartphone,
  Square,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  XmlWidget,
  extractMenuItems,
  extractXmlWidgets,
  parseAndroidFiles,
  validateCodeBraces,
  validateXmlStructure,
} from '../../utils/androidProject';
import { AndroidRunnerService } from '../../services/androidRunner';
import {
  renderEmulatorToPngDataUrl,
  saveEmulatorScreenshot,
} from '../../utils/emulatorScreenshots';

interface AndroidEmulatorProps {
  code: string;
  exerciseId?: string;
  exerciseTitle?: string;
}

export const AndroidEmulator: React.FC<AndroidEmulatorProps> = ({
  code,
  exerciseId,
  exerciseTitle,
}) => {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [screenMode, setScreenMode] = useState<'main' | 'second' | 'result_fragment' | 'exited'>('main');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showExitDialog, setShowExitDialog] = useState(false);

  // Dynamic Interactive Widget State (works for ANY XML layout!)
  const [numInputs, setNumInputs] = useState<Record<string, string>>({});
  const [checkedWidgets, setCheckedWidgets] = useState<Record<string, boolean>>({});
  const [resultText, setResultText] = useState<string>('');
  const [selectedRadio, setSelectedRadio] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  // Menu + DatePicker + Photo Picker State
  const [menuOpen, setMenuOpen] = useState(false);
  const [ex8Page, setEx8Page] = useState<'input' | 'display'>('input');
  const [personName, setPersonName] = useState('');
  const [personGender, setPersonGender] = useState<'Male' | 'Female'>('Male');
  const [personDob, setPersonDob] = useState('Not Selected');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerDateVal, setPickerDateVal] = useState('2007-03-04');
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  const files = useMemo(() => parseAndroidFiles(code), [code]);

  const buildError = useMemo(() => {
    for (const f of files) {
      if (!f.content.trim()) return `${f.name} is empty`;
      if (f.language === 'xml') {
        const err = validateXmlStructure(f.content, f.name);
        if (err) return err;
      } else {
        const err = validateCodeBraces(f.content, f.name);
        if (err) return err;
      }
    }
    return null;
  }, [files]);

  const codeText = useMemo(
    () =>
      files
        .filter((f) => f.language === 'java' || f.language === 'kotlin')
        .map((f) => f.content)
        .join('\n\n'),
    [files]
  );

  const mainXml = useMemo(
    () =>
      files.find((f) => f.name.toLowerCase() === 'activity_main.xml')?.content ||
      files.find((f) => f.language === 'xml')?.content ||
      '',
    [files]
  );
  const landXml = useMemo(
    () => files.find((f) => f.name.toLowerCase().includes('land'))?.content || '',
    [files]
  );
  const secondXml = useMemo(
    () => files.find((f) => f.name.toLowerCase().includes('second'))?.content || '',
    [files]
  );
  const inputFragXml = useMemo(
    () => files.find((f) => f.name.toLowerCase().includes('fragment_input'))?.content || '',
    [files]
  );
  const resultFragXml = useMemo(
    () => files.find((f) => f.name.toLowerCase().includes('fragment_result'))?.content || '',
    [files]
  );
  const menuXml = useMemo(
    () => files.find((f) => f.name.toLowerCase().includes('menu'))?.content || '',
    [files]
  );

  const activeXml = useMemo(() => {
    if (screenMode === 'second' && secondXml) return secondXml;
    if (screenMode === 'result_fragment' && resultFragXml) return resultFragXml;
    if (screenMode === 'main' && inputFragXml) return inputFragXml;
    if (orientation === 'landscape' && landXml) return landXml;
    return mainXml;
  }, [screenMode, orientation, mainXml, landXml, secondXml, inputFragXml, resultFragXml]);

  const widgets = useMemo(() => extractXmlWidgets(activeXml), [activeXml]);
  const menuItems = useMemo(() => extractMenuItems(menuXml), [menuXml]);

  // Detect specialized multi-screen/hardware patterns; otherwise use DYNAMIC_XML for ANY custom experiment!
  const appKind = useMemo(() => {
    if (menuXml && /DatePickerDialog/.test(codeText)) return 'PERSONAL_DETAILS';
    if (/onBackPressed|OnBackPressedCallback/.test(codeText) && /AlertDialog/.test(codeText)) {
      return 'BACK_ALERT';
    }
    if (inputFragXml || /InputFragment/.test(codeText)) return 'FRAGMENTS';
    if (secondXml || /SecondActivity/.test(codeText)) return 'MULTI_ACTIVITY';
    if (
      /RadioGroup/.test(mainXml) &&
      /Toast\.makeText/.test(codeText) &&
      !widgets.some((w) => w.tag === 'EditText')
    ) {
      return 'RADIO_TOAST';
    }
    return 'DYNAMIC_XML';
  }, [menuXml, codeText, mainXml, inputFragXml, secondXml, widgets]);

  const radioButtons = useMemo(() => widgets.filter((w) => w.tag === 'RadioButton'), [widgets]);

  useEffect(() => {
    if (radioButtons.length > 0 && !selectedRadio) {
      setSelectedRadio(radioButtons[0].text || radioButtons[0].id);
    }
  }, [radioButtons, selectedRadio]);

  const resetEmulatorState = () => {
    setScreenMode('main');
    setShowExitDialog(false);
    setToastMsg(null);
    setNumInputs({});
    setCheckedWidgets({});
    setResultText('');
    setSelectedRadio('');
    setUsername('');
    setPassword('');
    setMenuOpen(false);
    setEx8Page('input');
    setPersonName('');
    setPersonGender('Male');
    setPersonDob('Not Selected');
    setShowDatePicker(false);
    setPhotoPreviewUrl(null);
  };

  useEffect(() => {
    resetEmulatorState();
  }, [exerciseId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  // Executes ANY Android experiment dynamically using AndroidRunnerService
  const handleDynamicButtonClick = async (btn?: XmlWidget) => {
    const editWidgets = widgets.filter((w) => w.tag === 'EditText');
    const lines: string[] = [];

    editWidgets.forEach((w, idx) => {
      const key = w.id || `et_${idx}`;
      lines.push((numInputs[key] ?? '').trim());
    });

    widgets
      .filter((w) => w.tag === 'CheckBox' || w.tag === 'Switch')
      .forEach((w) => {
        if (w.id) {
          lines.push(`${w.id}=${Boolean(checkedWidgets[w.id] ?? w.checked)}`);
        }
      });

    if (selectedRadio) {
      lines.push(selectedRadio);
    }

    const res = await AndroidRunnerService.execute(code, lines.join('\n'), '', {
      forceBuiltin: true,
      enforceAndroid: true,
      clickedButtonId: btn?.id,
      clickedButtonOnClick: btn?.onClick,
    });

    if (res.isError) {
      showToast('Build/Runtime Error — check console');
      setResultText(res.log);
      return;
    }

    const out = (res.actualOutput || '').trim();
    if (out.startsWith('Toast:')) {
      showToast(out.replace(/^Toast:\s*/, ''));
    } else if (out) {
      setResultText(out);
    } else {
      showToast('Executed');
    }
  };

  const handleComputeSpecialized = (targetMode: 'second' | 'fragment') => {
    const editWidgets = widgets.filter((w) => w.tag === 'EditText');
    const keys =
      editWidgets.length >= 3
        ? editWidgets.slice(0, 3).map((w, idx) => w.id || `num_${idx}`)
        : ['num_0', 'num_1', 'num_2'];

    const rawStrings = keys.map((k) => (numInputs[k] ?? '').trim());
    if (targetMode === 'fragment' && rawStrings.some((s) => s === '')) {
      showToast('Please enter all numbers');
      return;
    }

    const nums = rawStrings.map((s) => {
      const n = Number(s === '' ? '0' : s);
      return Number.isNaN(n) ? 0 : n;
    });
    const maxVal = Math.max(...nums, 0);

    if (targetMode === 'second') {
      setResultText(`Greatest Number is: ${maxVal}`);
      setScreenMode('second');
    } else {
      setResultText(`The Greatest Number is: ${maxVal}`);
      setScreenMode('result_fragment');
    }
  };

  const handleSystemBack = () => {
    setMenuOpen(false);
    if (showDatePicker) {
      setShowDatePicker(false);
      return;
    }
    if (appKind === 'BACK_ALERT' && screenMode === 'main') {
      setShowExitDialog(true);
      return;
    }
    if (screenMode === 'second' || screenMode === 'result_fragment') {
      setScreenMode('main');
      return;
    }
    if (appKind === 'PERSONAL_DETAILS' && ex8Page === 'display') {
      setEx8Page('input');
      return;
    }
    showToast('Press Reset to reload MainActivity');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPhotoPreviewUrl(String(ev.target?.result || ''));
      showToast('Photo loaded');
    };
    reader.readAsDataURL(file);
  };

  const dialogTitle = codeText.match(/\.setTitle\(\s*"([^"]+)"\s*\)/)?.[1] || 'Alert !';
  const dialogMessage =
    codeText.match(/\.setMessage\(\s*"([^"]+)"\s*\)/)?.[1] || 'Do you want to exit ?';
  const dialogPos = codeText.match(/\.setPositiveButton\(\s*"([^"]+)"/)?.[1] || 'Yes';
  const dialogNeg = codeText.match(/\.setNegativeButton\(\s*"([^"]+)"/)?.[1] || 'No';

  const toolbarTitle =
    widgets.find((w) => w.tag === 'MaterialToolbar')?.text ||
    (screenMode === 'second'
      ? 'SecondActivity'
      : screenMode === 'result_fragment'
      ? 'ResultFragment'
      : exerciseTitle?.slice(0, 26) || 'MobileApp');

  const isLandscape = orientation === 'landscape';
  const hasLandscapeGuideline = isLandscape && Boolean(landXml) && /Guideline/.test(landXml);
  const screenBg =
    screenMode === 'second' && secondXml.includes('#E3F2FD') ? 'bg-[#E3F2FD]' : 'bg-white';

  // Identify likely output TextView ID (last TextView with an id, or tvResult / res)
  const outputTextViewId = useMemo(() => {
    const tvs = widgets.filter((w) => w.tag === 'TextView' && w.id);
    const explicit = tvs.find((w) => /res|result|output|ans|tv_/i.test(w.id));
    if (explicit) return explicit.id;
    return tvs.length > 0 ? tvs[tvs.length - 1].id : '';
  }, [widgets]);

  // Render dynamic XML widget list for ANY custom Android experiment
  const renderDynamicXmlWidgets = () => {
    const renderable = widgets.filter((w) =>
      [
        'TextView',
        'EditText',
        'Button',
        'CheckBox',
        'Switch',
        'RadioButton',
      ].includes(w.tag)
    );

    if (renderable.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 p-4">
          <div className="font-semibold text-slate-700 mb-1">Empty XML Layout</div>
          <div>Add TextView, EditText, Button, CheckBox, or RadioButton elements in XML to preview interactively.</div>
        </div>
      );
    }

    const renderSingleWidget = (w: XmlWidget, idx: number) => {
      const key = w.id || `${w.tag}_${idx}`;
      if (w.tag === 'EditText') {
        const isNum = /number|phone|decimal/i.test(w.inputType);
        const isPass = /password/i.test(w.inputType);
        return (
          <input
            key={key}
            type={isPass ? 'password' : isNum ? 'number' : 'text'}
            value={numInputs[key] ?? ''}
            onChange={(e) => setNumInputs((prev) => ({ ...prev, [key]: e.target.value }))}
            placeholder={w.hint || w.text || w.id || `Input ${idx + 1}`}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 focus:outline-none focus:border-indigo-500"
          />
        );
      }

      if (w.tag === 'Button') {
        return (
          <button
            key={key}
            type="button"
            onClick={() => handleDynamicButtonClick(w)}
            className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition"
          >
            {w.text || w.id || 'Submit'}
          </button>
        );
      }

      if (w.tag === 'CheckBox' || w.tag === 'Switch') {
        const checked = Boolean(checkedWidgets[key] ?? w.checked);
        return (
          <label
            key={key}
            className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <span>{w.text || w.id || w.tag}</span>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setCheckedWidgets((prev) => ({ ...prev, [key]: e.target.checked }))}
              className="accent-indigo-600"
            />
          </label>
        );
      }

      if (w.tag === 'RadioButton') {
        const label = w.text || w.id || `Option ${idx + 1}`;
        return (
          <label
            key={key}
            className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <input
              type="radio"
              name="dynamic_radio_group"
              checked={selectedRadio === label}
              onChange={() => setSelectedRadio(label)}
              className="accent-indigo-600"
            />
            <span>{label}</span>
          </label>
        );
      }

      // TextView
      const isOutputTarget = w.id && w.id === outputTextViewId;
      if (isOutputTarget) {
        return (
          <div
            key={key}
            className="p-2.5 rounded-lg bg-slate-100 border border-slate-200 text-center text-xs font-bold text-slate-900 break-words"
          >
            {resultText || w.text || 'Result will appear here'}
          </div>
        );
      }

      return (
        <div key={key} className="text-xs font-bold text-slate-800 text-center">
          {w.text || w.id}
        </div>
      );
    };

    if (hasLandscapeGuideline) {
      const leftWidgets = renderable.filter((w) => w.tag === 'EditText' || w.tag === 'CheckBox' || w.tag === 'Switch');
      const rightWidgets = renderable.filter((w) => w.tag === 'Button' || (w.tag === 'TextView' && w.id === outputTextViewId));
      return (
        <div className="grid grid-cols-2 gap-3 h-full items-center">
          <div className="space-y-1.5">
            {leftWidgets.map((w, i) => renderSingleWidget(w, i))}
          </div>
          <div className="space-y-2 flex flex-col justify-center">
            {rightWidgets.map((w, i) => renderSingleWidget(w, i + 100))}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {renderable.map((w, idx) => renderSingleWidget(w, idx))}
        {!outputTextViewId && resultText && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-center text-xs font-bold text-emerald-900">
            {resultText}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 p-3 flex flex-col gap-3 shadow-sm">
      {/* Emulator Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Smartphone className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white leading-tight">
              Android Live Emulator
            </div>
            <div className="text-[10px] text-slate-400 font-mono">
              Pixel 8 • API 34 •{' '}
              <span className="text-emerald-400">
                {screenMode === 'second'
                  ? 'SecondActivity'
                  : screenMode === 'result_fragment'
                  ? 'ResultFragment'
                  : screenMode === 'exited'
                  ? 'Destroyed'
                  : appKind === 'FRAGMENTS'
                  ? 'InputFragment'
                  : 'MainActivity'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {exerciseId && (
            <button
              type="button"
              onClick={() => {
                const png = renderEmulatorToPngDataUrl({
                  toolbarTitle,
                  screenMode,
                  appKind,
                  widgets,
                  outputTextViewId,
                  numInputs,
                  checkedWidgets,
                  selectedRadio,
                  resultText,
                  toastMsg,
                  showExitDialog,
                  dialogTitle,
                  dialogMessage,
                  dialogPos,
                  dialogNeg,
                  ex8Page,
                  personName,
                  personGender,
                  personDob,
                  username,
                  password,
                });
                if (png) {
                  saveEmulatorScreenshot(exerciseId, png);
                  showToast('Screenshot attached to Lab Record');
                }
              }}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/35 flex items-center gap-1 transition"
              title="Capture current emulator output and attach to Official Lab Record"
            >
              <Camera className="w-3 h-3" />
              <span>Attach Shot</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const png = renderEmulatorToPngDataUrl({
                toolbarTitle,
                screenMode,
                appKind,
                widgets,
                outputTextViewId,
                numInputs,
                checkedWidgets,
                selectedRadio,
                resultText,
                toastMsg,
                showExitDialog,
                dialogTitle,
                dialogMessage,
                dialogPos,
                dialogNeg,
                ex8Page,
                personName,
                personGender,
                personDob,
                username,
                password,
              });
              if (!png) return;
              const a = document.createElement('a');
              a.href = png;
              a.download = `${(exerciseTitle || 'emulator_output').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.png`;
              a.click();
              showToast('PNG Screenshot saved');
            }}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 flex items-center gap-1 transition"
            title="Download emulator screenshot as PNG"
          >
            <Download className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'portrait' ? 'landscape' : 'portrait'))}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition flex items-center gap-1 ${
              isLandscape
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
            }`}
            title="Toggle Portrait / Landscape Orientation"
          >
            <RotateCw className="w-3 h-3" />
            <span>{isLandscape ? 'Landscape' : 'Portrait'}</span>
          </button>
          <button
            type="button"
            onClick={resetEmulatorState}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 flex items-center gap-1 transition"
            title="Restart Android Activity"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {buildError && (
        <div className="bg-rose-950/80 border border-rose-700 text-rose-200 rounded-xl p-2.5 text-[11px] font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-rose-300">Gradle / XML Preview Warning</div>
            <div>{buildError}</div>
          </div>
        </div>
      )}

      {/* Device Bezel */}
      <div className="flex justify-center py-1 overflow-x-auto">
        <div
          className={`bg-slate-950 border-[6px] border-slate-800 rounded-[28px] shadow-2xl flex flex-col overflow-hidden relative transition-all duration-200 ${
            isLandscape ? 'w-full max-w-[460px] h-[270px]' : 'w-[285px] h-[495px]'
          }`}
        >
          {/* Status Bar */}
          <div className="bg-slate-900 text-white px-4 py-1 flex items-center justify-between text-[10px] font-semibold shrink-0">
            <span>9:41</span>
            <div className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-slate-700" />
            <div className="flex items-center gap-1.5 text-slate-300">
              <Signal className="w-2.5 h-2.5" />
              <Wifi className="w-2.5 h-2.5" />
              <Battery className="w-3 h-3" />
            </div>
          </div>

          {/* App Toolbar / ActionBar */}
          <div className="bg-indigo-600 text-white px-3 py-2 flex items-center justify-between shadow-xs shrink-0 relative">
            <span className="text-xs font-bold truncate">{toolbarTitle}</span>
            {menuItems.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="p-1 rounded hover:bg-indigo-500 transition"
                  title="Options Menu"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-7 w-36 bg-white text-slate-800 rounded-lg shadow-xl border border-slate-200 py-1 z-30">
                    {menuItems.map((item) => (
                      <button
                        key={item.id || item.title}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (item.id.includes('display') || item.title.toLowerCase().includes('display')) {
                            setEx8Page('display');
                          } else {
                            setEx8Page('input');
                          }
                        }}
                        className="w-full text-left px-3 py-1.5 text-[11px] font-semibold hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Screen Body */}
          <div className={`flex-1 ${screenBg} text-slate-900 p-3.5 overflow-y-auto relative`}>
            {screenMode === 'exited' ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                <div className="text-xs font-bold text-slate-500">Activity Closed via finish()</div>
                <button
                  type="button"
                  onClick={resetEmulatorState}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                >
                  Relaunch App
                </button>
              </div>
            ) : appKind === 'BACK_ALERT' ? (
              <div className="space-y-3 pt-2">
                <div className="text-center text-xs font-bold text-slate-700">Login Screen</div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-slate-50 focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-slate-50 focus:outline-none focus:border-indigo-500"
                />
                <div className="mt-4 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-center text-[11px] font-semibold text-amber-800">
                  Press the Back Button (◀) below to test onBackPressed() AlertDialog
                </div>
              </div>
            ) : appKind === 'RADIO_TOAST' ? (
              <div className="space-y-3 pt-2">
                <div className="text-xs font-bold text-slate-800">
                  {widgets.find((w) => w.tag === 'TextView')?.text || 'Select Option'}
                </div>
                <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  {(radioButtons.length > 0
                    ? radioButtons
                    : [
                        { id: 'r2', text: 'BSC' },
                        { id: 'r1', text: 'BCA' },
                      ]
                  ).map((rb, i) => {
                    const label = rb.text || `Option ${i + 1}`;
                    return (
                      <label key={rb.id || label} className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="radio"
                          name="emu_radio"
                          checked={selectedRadio === label}
                          onChange={() => setSelectedRadio(label)}
                          className="accent-indigo-600"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => showToast(selectedRadio || 'BCA')}
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase tracking-wide shadow-xs"
                >
                  {widgets.find((w) => w.tag === 'Button')?.text || 'enter'}
                </button>
              </div>
            ) : appKind === 'PERSONAL_DETAILS' ? (
              ex8Page === 'input' ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-black text-indigo-700">Input Details</div>
                  <input
                    type="text"
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                    placeholder="Enter Full Name"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50"
                  />
                  <div className="flex items-center gap-4 text-xs">
                    {(['Male', 'Female'] as const).map((g) => (
                      <label key={g} className="flex items-center gap-1.5 font-semibold cursor-pointer">
                        <input
                          type="radio"
                          name="ex8_gender"
                          checked={personGender === g}
                          onChange={() => setPersonGender(g)}
                          className="accent-indigo-600"
                        />
                        <span>{g}</span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDatePicker(true)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Pick DOB</span>
                  </button>
                  <div className="text-[11px] font-mono text-slate-600">DOB: {personDob}</div>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    {photoPreviewUrl && (
                      <img src={photoPreviewUrl} alt="Preview" className="w-9 h-9 rounded-lg object-cover border border-slate-300" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      showToast('Details Saved');
                      setEx8Page('display');
                    }}
                    className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    Save &amp; View in Display Details
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-center pt-2">
                  <div className="text-xs font-black text-indigo-700">Display Details</div>
                  <div className="w-16 h-16 rounded-full mx-auto bg-slate-100 border border-slate-300 overflow-hidden flex items-center justify-center text-[10px] text-slate-400">
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} alt="User" className="w-full h-full object-cover" />
                    ) : (
                      'No Photo'
                    )}
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left text-xs space-y-1 font-mono">
                    <div>Name: {personName || 'Not Entered'}</div>
                    <div>Gender: {personGender}</div>
                    <div>DOB: {personDob}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEx8Page('input')}
                    className="px-3 py-1 rounded-lg bg-slate-200 text-slate-800 text-[11px] font-bold"
                  >
                    Edit in Input Details
                  </button>
                </div>
              )
            ) : screenMode === 'second' ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-4">
                <div className="text-sm font-black text-slate-900">
                  {resultText || 'SecondActivity Result'}
                </div>
                <button
                  type="button"
                  onClick={() => setScreenMode('main')}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold shadow-xs"
                >
                  {widgets.find((w) => w.tag === 'Button')?.text || 'Go Back'}
                </button>
              </div>
            ) : screenMode === 'result_fragment' ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  Result Fragment
                </div>
                <div className="text-sm font-black text-slate-900 bg-indigo-50 border border-indigo-200 px-3 py-2.5 rounded-xl">
                  {resultText}
                </div>
                <div className="text-[10px] text-slate-500">
                  Tap ◀ Back to pop Fragment backstack
                </div>
              </div>
            ) : appKind === 'MULTI_ACTIVITY' || appKind === 'FRAGMENTS' ? (
              <div className="space-y-2.5">
                {appKind === 'FRAGMENTS' && (
                  <div className="text-xs font-black text-indigo-700 text-center">
                    Greatest Number Finder
                  </div>
                )}
                {(widgets.filter((w) => w.tag === 'EditText').length > 0
                  ? widgets.filter((w) => w.tag === 'EditText').slice(0, 3)
                  : [
                      { id: 'num_0', hint: 'Number 1' },
                      { id: 'num_1', hint: 'Number 2' },
                      { id: 'num_2', hint: 'Number 3' },
                    ]
                ).map((w, idx) => {
                  const key = w.id || `num_${idx}`;
                  return (
                    <input
                      key={key}
                      type="number"
                      value={numInputs[key] ?? ''}
                      onChange={(e) =>
                        setNumInputs((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      placeholder={w.hint || `Enter Number ${idx + 1}`}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 focus:outline-none focus:border-indigo-500"
                    />
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    handleComputeSpecialized(appKind === 'MULTI_ACTIVITY' ? 'second' : 'fragment')
                  }
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
                >
                  {widgets.find((w) => w.tag === 'Button')?.text || 'Find Greatest'}
                </button>
              </div>
            ) : (
              renderDynamicXmlWidgets()
            )}

            {/* AlertDialog Overlay */}
            {showExitDialog && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
                <div className="bg-white rounded-xl p-4 w-full max-w-[230px] shadow-xl space-y-2.5">
                  <div className="text-sm font-bold text-slate-900">{dialogTitle}</div>
                  <div className="text-xs text-slate-600">{dialogMessage}</div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowExitDialog(false)}
                      className="text-xs font-bold text-indigo-600 uppercase"
                    >
                      {dialogNeg}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExitDialog(false);
                        setScreenMode('exited');
                      }}
                      className="text-xs font-bold text-rose-600 uppercase"
                    >
                      {dialogPos}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* DatePickerDialog Modal */}
            {showDatePicker && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
                <div className="bg-white rounded-xl p-3.5 w-full max-w-[230px] shadow-xl space-y-3">
                  <div className="text-xs font-bold text-indigo-700">Select Date of Birth</div>
                  <input
                    type="date"
                    value={pickerDateVal}
                    onChange={(e) => setPickerDateVal(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                  />
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowDatePicker(false)}
                      className="text-xs font-bold text-slate-500"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const [y, m, d] = pickerDateVal.split('-');
                        setPersonDob(`${Number(d)}/${Number(m)}/${y}`);
                        setShowDatePicker(false);
                      }}
                      className="text-xs font-bold text-indigo-600"
                    >
                      OK
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Android Toast Overlay */}
            {toastMsg && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-800/95 text-white text-[11px] font-medium px-3.5 py-1.5 rounded-full shadow-lg z-40 whitespace-nowrap">
                {toastMsg}
              </div>
            )}
          </div>

          {/* Android Navigation Bar */}
          <div className="bg-slate-900 text-slate-300 px-8 py-2 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={handleSystemBack}
              className="p-1 rounded hover:bg-slate-800 hover:text-white transition"
              title="Android System Back Button"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setScreenMode('main')}
              className="p-1 rounded hover:bg-slate-800 hover:text-white transition"
              title="Android Home"
            >
              <Circle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => showToast(`Active files: ${files.length}`)}
              className="p-1 rounded hover:bg-slate-800 hover:text-white transition"
              title="Recent Apps"
            >
              <Square className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
