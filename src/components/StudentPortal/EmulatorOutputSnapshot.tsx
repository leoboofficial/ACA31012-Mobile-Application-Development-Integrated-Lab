import React, { useMemo } from 'react';
import { Battery, Signal, Wifi } from 'lucide-react';
import { extractMenuItems, extractXmlWidgets, parseAndroidFiles } from '../../utils/androidProject';

interface EmulatorOutputSnapshotProps {
  title: string;
  code: string;
  publicInput: string;
  actualOutput: string;
  customScreenshotUrl?: string;
}

/**
 * Renders a crisp, print-ready Pixel Android Emulator screenshot showing the
 * exact UI layout, input values, and output (TextView, Toast, AlertDialog,
 * SecondActivity, or ResultFragment) for each experiment in the Lab Record.
 */
export const EmulatorOutputSnapshot: React.FC<EmulatorOutputSnapshotProps> = ({
  title,
  code,
  publicInput,
  actualOutput,
  customScreenshotUrl,
}) => {
  const snapshotData = useMemo(() => {
    const files = parseAndroidFiles(code);
    const codeText = files
      .filter((f) => f.language === 'java' || f.language === 'kotlin')
      .map((f) => f.content)
      .join('\n\n');

    const mainXml =
      files.find((f) => f.name.toLowerCase() === 'activity_main.xml')?.content ||
      files.find((f) => f.language === 'xml')?.content ||
      '';
    const secondXml = files.find((f) => f.name.toLowerCase().includes('second'))?.content || '';
    const resultFragXml =
      files.find((f) => f.name.toLowerCase().includes('fragment_result'))?.content || '';
    const inputFragXml =
      files.find((f) => f.name.toLowerCase().includes('fragment_input'))?.content || '';
    const menuXml = files.find((f) => f.name.toLowerCase().includes('menu'))?.content || '';

    const cleanOut = (actualOutput || '').trim();
    const isSecondScreen = cleanOut.startsWith('SecondActivity:') || Boolean(secondXml && /SecondActivity/.test(codeText));
    const isResultFrag =
      cleanOut.startsWith('The Greatest Number is:') ||
      Boolean(resultFragXml && /ResultFragment/.test(codeText));
    const isBackAlert =
      cleanOut.startsWith('AlertDialog:') ||
      (/onBackPressed|OnBackPressedCallback/.test(codeText) && /AlertDialog/.test(codeText));
    const isPersonalDetails = Boolean(menuXml && /DatePickerDialog/.test(codeText));
    const menuItems = extractMenuItems(menuXml);

    const activeXml = isSecondScreen && secondXml
      ? secondXml
      : isResultFrag && resultFragXml
      ? resultFragXml
      : inputFragXml || mainXml;

    const widgets = extractXmlWidgets(activeXml);
    const isRadioToast =
      !widgets.some((w) => w.tag === 'EditText') &&
      /RadioGroup/.test(mainXml) &&
      /Toast\.makeText/.test(codeText);

    const inputLines = (publicInput || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const tvs = widgets.filter((w) => w.tag === 'TextView' && w.id);
    const outputTextViewId =
      tvs.find((w) => /res|result|output|ans|tv_/i.test(w.id))?.id ||
      (tvs.length > 0 ? tvs[tvs.length - 1].id : '');

    const toolbarTitle =
      widgets.find((w) => w.tag === 'MaterialToolbar')?.text ||
      (isSecondScreen
        ? 'SecondActivity'
        : isResultFrag
        ? 'ResultFragment'
        : title.slice(0, 22) || 'MobileApp');

    // Parse AlertDialog details
    let dialogTitle = codeText.match(/\.setTitle\(\s*"([^"]+)"\s*\)/)?.[1] || 'Alert !';
    let dialogMessage =
      codeText.match(/\.setMessage\(\s*"([^"]+)"\s*\)/)?.[1] || 'Do you want to exit ?';
    const dialogPos = codeText.match(/\.setPositiveButton\(\s*"([^"]+)"/)?.[1] || 'Yes';
    const dialogNeg = codeText.match(/\.setNegativeButton\(\s*"([^"]+)"/)?.[1] || 'No';

    if (cleanOut.startsWith('AlertDialog:')) {
      const m = cleanOut.match(/^AlertDialog:\s*([^|]+)\|\s*([^\[]+)/);
      if (m) {
        dialogTitle = m[1].trim();
        dialogMessage = m[2].trim();
      }
    }

    const toastText = cleanOut.startsWith('Toast:')
      ? cleanOut.replace(/^Toast:\s*/, '').trim()
      : '';

    return {
      widgets,
      menuItems,
      inputLines,
      outputTextViewId,
      toolbarTitle,
      cleanOut,
      toastText,
      isSecondScreen,
      isResultFrag,
      isBackAlert,
      isPersonalDetails,
      isRadioToast,
      dialogTitle,
      dialogMessage,
      dialogPos,
      dialogNeg,
    };
  }, [code, publicInput, actualOutput, title]);

  if (customScreenshotUrl) {
    return (
      <div className="flex flex-col items-center break-inside-avoid">
        <div className="w-[175px] rounded-2xl border-2 border-slate-800 bg-slate-950 p-1.5 shadow-sm print:shadow-none print:border-black">
          <img
            src={customScreenshotUrl}
            alt={`Emulator output screenshot for ${title}`}
            className="w-full h-auto rounded-xl object-contain bg-white"
          />
        </div>
        <span className="text-[9px] font-sans font-semibold text-slate-500 mt-1 print:text-black">
          Captured Emulator Screenshot
        </span>
      </div>
    );
  }

  const {
    widgets,
    inputLines,
    outputTextViewId,
    toolbarTitle,
    cleanOut,
    toastText,
    isSecondScreen,
    isResultFrag,
    isBackAlert,
    isPersonalDetails,
    isRadioToast,
    dialogTitle,
    dialogMessage,
    dialogPos,
    dialogNeg,
  } = snapshotData;

  const renderable = widgets.filter((w) =>
    ['TextView', 'EditText', 'Button', 'CheckBox', 'Switch', 'RadioButton'].includes(w.tag)
  );

  let editIdx = 0;

  return (
    <div className="flex flex-col items-center break-inside-avoid font-sans">
      <div className="w-[175px] bg-slate-950 border-[3px] border-slate-800 rounded-[18px] overflow-hidden shadow-xs print:shadow-none print:border-slate-900">
        {/* Status Bar */}
        <div className="bg-slate-900 text-white px-2.5 py-0.5 flex items-center justify-between text-[7px] font-semibold">
          <span>9:41</span>
          <div className="w-1.5 h-1.5 rounded-full bg-slate-800 border border-slate-700" />
          <div className="flex items-center gap-1 text-slate-300">
            <Signal className="w-2 h-2" />
            <Wifi className="w-2 h-2" />
            <Battery className="w-2.5 h-2.5" />
          </div>
        </div>

        {/* Material ActionBar */}
        <div className="bg-indigo-600 text-white px-2.5 py-1.5 text-[8.5px] font-bold truncate">
          {toolbarTitle}
        </div>

        {/* Phone Screen Body */}
        <div
          className={`min-h-[175px] p-2 text-slate-900 relative flex flex-col justify-start ${
            isSecondScreen ? 'bg-[#E3F2FD]' : 'bg-white'
          }`}
        >
          {isBackAlert ? (
            <div className="space-y-1.5 pt-1">
              <div className="text-[8px] font-bold text-center text-slate-600">Login Screen</div>
              <div className="border border-slate-300 rounded px-1.5 py-1 text-[7.5px] bg-slate-50 text-slate-500">
                Username
              </div>
              <div className="border border-slate-300 rounded px-1.5 py-1 text-[7.5px] bg-slate-50 text-slate-500">
                ••••••
              </div>
              {/* AlertDialog Popup */}
              <div className="absolute inset-0 bg-black/45 flex items-center justify-center p-2">
                <div className="bg-white rounded-lg p-2 w-full shadow-md border border-slate-200 space-y-1">
                  <div className="text-[8.5px] font-bold text-slate-900">{dialogTitle}</div>
                  <div className="text-[7.5px] text-slate-600 leading-tight">{dialogMessage}</div>
                  <div className="flex justify-end gap-2 pt-1 text-[7px] font-bold">
                    <span className="text-indigo-600 uppercase">{dialogNeg}</span>
                    <span className="text-rose-600 uppercase">{dialogPos}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : isPersonalDetails ? (
            <div className="space-y-1.5 pt-1">
              <div className="text-[8px] font-black text-indigo-700 text-center">Display Details</div>
              <div className="w-8 h-8 rounded-full mx-auto bg-indigo-50 border border-indigo-200 flex items-center justify-center text-[6.5px] font-bold text-indigo-700">
                PHOTO
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-1.5 font-mono text-[7px] space-y-0.5 text-slate-800 whitespace-pre-wrap">
                {cleanOut ||
                  `Name: ${inputLines[0] || 'Student'}\nGender: ${inputLines[1] || 'Male'}\nDOB: ${inputLines[2] || '04/03/2007'}`}
              </div>
            </div>
          ) : isSecondScreen || isResultFrag ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-6">
              {isResultFrag && (
                <div className="text-[7px] font-bold uppercase tracking-wider text-indigo-600">
                  Result Fragment
                </div>
              )}
              <div className="text-[8.5px] font-black text-slate-900 bg-white/90 border border-indigo-200 rounded-lg px-2 py-2 shadow-2xs">
                {cleanOut.replace(/^SecondActivity:\s*/, 'Greatest Number is: ')}
              </div>
              {isSecondScreen && (
                <div className="px-2.5 py-0.5 rounded bg-indigo-600 text-white text-[7px] font-bold">
                  Go Back
                </div>
              )}
            </div>
          ) : isRadioToast ? (
            <div className="space-y-1.5 pt-1">
              <div className="text-[8px] font-bold text-slate-800">
                {widgets.find((w) => w.tag === 'TextView')?.text || 'Select Option'}
              </div>
              <div className="space-y-1 bg-slate-50 border border-slate-200 rounded p-1.5">
                {(widgets.filter((w) => w.tag === 'RadioButton').length > 0
                  ? widgets.filter((w) => w.tag === 'RadioButton')
                  : [
                      { id: 'r1', text: 'BCA' },
                      { id: 'r2', text: 'BSC' },
                    ]
                ).map((rb, i) => {
                  const label = rb.text || `Option ${i + 1}`;
                  const selected =
                    toastText.toLowerCase() === label.toLowerCase() ||
                    inputLines.some((l) => l.toLowerCase() === label.toLowerCase()) ||
                    (i === 0 && !toastText && inputLines.length === 0);
                  return (
                    <div key={rb.id || label} className="flex items-center gap-1.5 text-[7.5px] font-semibold">
                      <span
                        className={`w-2.5 h-2.5 rounded-full border flex items-center justify-center ${
                          selected ? 'border-indigo-600' : 'border-slate-400'
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />}
                      </span>
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="w-full py-1 rounded bg-indigo-600 text-white text-[7.5px] font-bold text-center uppercase">
                {widgets.find((w) => w.tag === 'Button')?.text || 'ENTER'}
              </div>
            </div>
          ) : renderable.length > 0 ? (
            <div className="space-y-1">
              {renderable.slice(0, 7).map((w, idx) => {
                if (w.tag === 'EditText') {
                  const val = inputLines[editIdx] ?? w.hint ?? w.text ?? w.id ?? '';
                  const hasInput = inputLines[editIdx] !== undefined;
                  editIdx++;
                  return (
                    <div
                      key={`${w.id}_${idx}`}
                      className={`border border-slate-300 rounded px-1.5 py-0.5 text-[7.5px] bg-slate-50 truncate ${
                        hasInput ? 'text-slate-900 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {val || `Input ${editIdx}`}
                    </div>
                  );
                }
                if (w.tag === 'Button') {
                  return (
                    <div
                      key={`${w.id}_${idx}`}
                      className="w-full py-1 rounded bg-indigo-600 text-white text-[7.5px] font-bold text-center truncate px-1"
                    >
                      {w.text || w.id || 'Submit'}
                    </div>
                  );
                }
                if (w.tag === 'CheckBox' || w.tag === 'Switch') {
                  const checked =
                    Boolean(w.checked) ||
                    inputLines.some((l) => l.toLowerCase().includes((w.id || '').toLowerCase()) && l.includes('true'));
                  return (
                    <div
                      key={`${w.id}_${idx}`}
                      className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-[7.5px]"
                    >
                      <span className="truncate">{w.text || w.id}</span>
                      <span
                        className={`w-2.5 h-2.5 rounded-xs ${
                          checked ? 'bg-indigo-600' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                  );
                }
                if (w.tag === 'RadioButton') {
                  const label = w.text || w.id;
                  const selected = inputLines.some((l) => l.toLowerCase() === label.toLowerCase());
                  return (
                    <div key={`${w.id}_${idx}`} className="flex items-center gap-1 text-[7.5px]">
                      <span
                        className={`w-2 h-2 rounded-full border ${
                          selected ? 'bg-indigo-600 border-indigo-600' : 'border-slate-400'
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </div>
                  );
                }

                // TextView
                const isTarget = w.id && w.id === outputTextViewId;
                if (isTarget) {
                  return (
                    <div
                      key={`${w.id}_${idx}`}
                      className="p-1.5 rounded bg-slate-100 border border-slate-300 text-center text-[8px] font-bold text-slate-900 break-words"
                    >
                      {(!toastText && cleanOut) || w.text || 'Output'}
                    </div>
                  );
                }
                return (
                  <div key={`${w.id}_${idx}`} className="text-[7.5px] font-bold text-slate-700 text-center truncate">
                    {w.text || w.id}
                  </div>
                );
              })}

              {!outputTextViewId && cleanOut && !toastText && (
                <div className="p-1.5 rounded bg-emerald-50 border border-emerald-200 text-center text-[7.5px] font-bold text-emerald-900 break-words">
                  {cleanOut}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-2 text-center">
              <div className="text-[8px] font-mono font-bold text-slate-800 bg-slate-100 border border-slate-200 rounded p-2 break-words">
                {cleanOut || 'Executed on Emulator'}
              </div>
            </div>
          )}

          {/* Toast Pill */}
          {toastText && (
            <div className="mt-auto pt-2 flex justify-center">
              <div className="bg-slate-800 text-white text-[7.5px] font-semibold px-2.5 py-0.5 rounded-full shadow-xs text-center truncate max-w-full">
                {toastText}
              </div>
            </div>
          )}
        </div>

        {/* Navigation Bar */}
        <div className="bg-slate-900 text-slate-400 px-5 py-1 flex items-center justify-between text-[7px]">
          <span>◀</span>
          <span>●</span>
          <span>■</span>
        </div>
      </div>
      <span className="text-[9px] font-sans font-semibold text-slate-500 mt-1 print:text-black">
        Emulator Output Preview
      </span>
    </div>
  );
};
