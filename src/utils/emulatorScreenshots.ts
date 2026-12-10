import { XmlWidget } from './androidProject';

export const EMU_SCREENSHOTS_STORAGE_KEY = 'javalab_pro_emu_screenshots';

export function loadSavedEmulatorScreenshots(): Record<string, string> {
  try {
    const raw = localStorage.getItem(EMU_SCREENSHOTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveEmulatorScreenshot(exerciseId: string, dataUrl: string): Record<string, string> {
  const current = loadSavedEmulatorScreenshots();
  const next = { ...current, [exerciseId]: dataUrl };
  try {
    localStorage.setItem(EMU_SCREENSHOTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function removeEmulatorScreenshot(exerciseId: string): Record<string, string> {
  const current = loadSavedEmulatorScreenshots();
  const next = { ...current };
  delete next[exerciseId];
  try {
    localStorage.setItem(EMU_SCREENSHOTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export interface EmulatorSnapshotRenderParams {
  toolbarTitle: string;
  screenMode: 'main' | 'second' | 'result_fragment' | 'exited';
  appKind: string;
  widgets: XmlWidget[];
  outputTextViewId: string;
  numInputs: Record<string, string>;
  checkedWidgets: Record<string, boolean>;
  selectedRadio: string;
  resultText: string;
  toastMsg: string | null;
  showExitDialog: boolean;
  dialogTitle: string;
  dialogMessage: string;
  dialogPos: string;
  dialogNeg: string;
  ex8Page: 'input' | 'display';
  personName: string;
  personGender: string;
  personDob: string;
  username: string;
  password: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(' ');
    let cur = '';
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = word;
      } else {
        cur = test;
      }
    }
    lines.push(cur);
  }
  return lines;
}

/**
 * Renders the exact current Android Live Emulator frame to a crisp 2x PNG data URL.
 */
export function renderEmulatorToPngDataUrl(params: EmulatorSnapshotRenderParams): string {
  const width = 300;
  const height = 520;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  // Outer bezel
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, 0, 0, width, height, 28);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 2, 2, width - 4, height - 4, 26);
  ctx.stroke();

  const screenX = 8;
  const screenY = 8;
  const screenW = width - 16;
  const screenH = height - 16;

  // Clip inner screen
  ctx.save();
  drawRoundedRect(ctx, screenX, screenY, screenW, screenH, 20);
  ctx.clip();

  // Screen background
  ctx.fillStyle =
    params.screenMode === 'second' ? '#E3F2FD' : '#FFFFFF';
  ctx.fillRect(screenX, screenY, screenW, screenH);

  // Status bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(screenX, screenY, screenW, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('9:41', screenX + 14, screenY + 16);
  // Camera punch hole
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(width / 2, screenY + 12, 4, 0, Math.PI * 2);
  ctx.fill();
  // Signal / Battery indicator
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(screenX + screenW - 30, screenY + 8, 14, 8);
  ctx.fillRect(screenX + screenW - 15, screenY + 10, 2, 4);

  // Material Toolbar
  const toolbarY = screenY + 24;
  ctx.fillStyle = '#4f46e5';
  ctx.fillRect(screenX, toolbarY, screenW, 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  const titleText =
    params.toolbarTitle.length > 28
      ? params.toolbarTitle.slice(0, 26) + '...'
      : params.toolbarTitle;
  ctx.fillText(titleText, screenX + 12, toolbarY + 22);

  // Content area
  const bodyX = screenX + 14;
  let curY = toolbarY + 52;
  const bodyW = screenW - 28;
  const navBarH = 34;
  const contentBottom = screenY + screenH - navBarH;

  if (params.screenMode === 'exited') {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Activity Closed via finish()', width / 2, toolbarY + 200);
    ctx.textAlign = 'left';
  } else if (params.appKind === 'BACK_ALERT') {
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Login Screen', width / 2, curY);
    ctx.textAlign = 'left';
    curY += 16;

    const fields = [params.username || 'Username', params.password ? '••••••' : 'Password'];
    for (const val of fields) {
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, bodyX, curY, bodyW, 32, 8);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.font = '11px sans-serif';
      ctx.fillText(val, bodyX + 10, curY + 20);
      curY += 42;
    }
  } else if (params.appKind === 'RADIO_TOAST') {
    const tv = params.widgets.find((w) => w.tag === 'TextView')?.text || 'Select Option';
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(tv, bodyX, curY);
    curY += 14;

    const rbs = params.widgets.filter((w) => w.tag === 'RadioButton');
    const items = rbs.length > 0 ? rbs : [{ id: 'r1', text: 'BCA' }, { id: 'r2', text: 'BSC' }];
    for (const rb of items) {
      const label = rb.text || rb.id;
      const isSelected = params.selectedRadio === label;
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, bodyX, curY, bodyW, 30, 8);
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bodyX + 16, curY + 15, 6, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? '#4f46e5' : '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (isSelected) {
        ctx.fillStyle = '#4f46e5';
        ctx.beginPath();
        ctx.arc(bodyX + 16, curY + 15, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(label, bodyX + 30, curY + 19);
      curY += 36;
    }

    const btnText = params.widgets.find((w) => w.tag === 'Button')?.text || 'ENTER';
    ctx.fillStyle = '#4f46e5';
    drawRoundedRect(ctx, bodyX, curY + 4, bodyW, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(btnText.toUpperCase(), width / 2, curY + 25);
    ctx.textAlign = 'left';
  } else if (params.appKind === 'PERSONAL_DETAILS' && params.ex8Page === 'display') {
    ctx.fillStyle = '#4338ca';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Display Details', width / 2, curY);
    ctx.textAlign = 'left';
    curY += 20;

    ctx.fillStyle = '#f8fafc';
    drawRoundedRect(ctx, bodyX, curY, bodyW, 84, 10);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '11px monospace';
    ctx.fillText(`Name: ${params.personName || 'Not Entered'}`, bodyX + 12, curY + 24);
    ctx.fillText(`Gender: ${params.personGender}`, bodyX + 12, curY + 46);
    ctx.fillText(`DOB: ${params.personDob}`, bodyX + 12, curY + 68);
  } else if (params.screenMode === 'second' || params.screenMode === 'result_fragment') {
    if (params.screenMode === 'result_fragment') {
      ctx.fillStyle = '#4f46e5';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RESULT FRAGMENT', width / 2, toolbarY + 140);
    }
    ctx.fillStyle = '#eef2ff';
    drawRoundedRect(ctx, bodyX + 10, toolbarY + 155, bodyW - 20, 56, 12);
    ctx.fill();
    ctx.strokeStyle = '#c7d2fe';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(params.resultText || 'Result', width / 2, toolbarY + 188);
    ctx.textAlign = 'left';
  } else {
    // Dynamic XML widgets
    const renderable = params.widgets.filter((w) =>
      ['TextView', 'EditText', 'Button', 'CheckBox', 'Switch', 'RadioButton'].includes(w.tag)
    );
    renderable.forEach((w, idx) => {
      if (curY > contentBottom - 40) return;
      const key = w.id || `${w.tag}_${idx}`;
      if (w.tag === 'EditText') {
        const val = params.numInputs[key] || w.hint || w.text || w.id || `Input ${idx + 1}`;
        const hasVal = Boolean(params.numInputs[key]);
        ctx.fillStyle = '#f8fafc';
        drawRoundedRect(ctx, bodyX, curY, bodyW, 30, 7);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = hasVal ? '#0f172a' : '#94a3b8';
        ctx.font = '11px sans-serif';
        ctx.fillText(String(val).slice(0, 32), bodyX + 10, curY + 19);
        curY += 38;
      } else if (w.tag === 'Button') {
        ctx.fillStyle = '#4f46e5';
        drawRoundedRect(ctx, bodyX, curY, bodyW, 32, 8);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText((w.text || w.id || 'Submit').slice(0, 28), width / 2, curY + 20);
        ctx.textAlign = 'left';
        curY += 42;
      } else if (w.tag === 'CheckBox' || w.tag === 'Switch') {
        const checked = Boolean(params.checkedWidgets[key] ?? w.checked);
        ctx.fillStyle = '#f8fafc';
        drawRoundedRect(ctx, bodyX, curY, bodyW, 28, 7);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 11px sans-serif';
        ctx.fillText(w.text || w.id || w.tag, bodyX + 10, curY + 18);
        ctx.fillStyle = checked ? '#4f46e5' : '#cbd5e1';
        drawRoundedRect(ctx, bodyX + bodyW - 24, curY + 7, 14, 14, 3);
        ctx.fill();
        curY += 35;
      } else if (w.tag === 'RadioButton') {
        const label = w.text || w.id || `Option ${idx + 1}`;
        const checked = params.selectedRadio === label;
        ctx.fillStyle = '#f8fafc';
        drawRoundedRect(ctx, bodyX, curY, bodyW, 28, 7);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.stroke();
        ctx.fillStyle = checked ? '#4f46e5' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(bodyX + 14, curY + 14, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 11px sans-serif';
        ctx.fillText(label, bodyX + 26, curY + 18);
        curY += 34;
      } else {
        const isOut = w.id && w.id === params.outputTextViewId;
        const txt = isOut ? (params.resultText || w.text || 'Result') : (w.text || w.id || '');
        if (isOut) {
          ctx.font = 'bold 11px sans-serif';
          const wrapped = wrapTextLines(ctx, txt, bodyW - 16);
          const boxH = Math.max(34, wrapped.length * 15 + 16);
          ctx.fillStyle = '#f1f5f9';
          drawRoundedRect(ctx, bodyX, curY, bodyW, boxH, 8);
          ctx.fill();
          ctx.strokeStyle = '#cbd5e1';
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'center';
          wrapped.forEach((line, lIdx) => {
            ctx.fillText(line, width / 2, curY + 21 + lIdx * 15);
          });
          ctx.textAlign = 'left';
          curY += boxH + 10;
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(txt.slice(0, 34), width / 2, curY + 14);
          ctx.textAlign = 'left';
          curY += 24;
        }
      }
    });

    if (!params.outputTextViewId && params.resultText) {
      ctx.font = 'bold 11px sans-serif';
      const wrapped = wrapTextLines(ctx, params.resultText, bodyW - 16);
      const boxH = Math.max(34, wrapped.length * 15 + 16);
      ctx.fillStyle = '#ecfdf5';
      drawRoundedRect(ctx, bodyX, curY, bodyW, boxH, 8);
      ctx.fill();
      ctx.strokeStyle = '#a7f3d0';
      ctx.stroke();
      ctx.fillStyle = '#065f46';
      ctx.textAlign = 'center';
      wrapped.forEach((line, lIdx) => {
        ctx.fillText(line, width / 2, curY + 21 + lIdx * 15);
      });
      ctx.textAlign = 'left';
    }
  }

  // AlertDialog overlay
  if (params.showExitDialog) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(screenX, toolbarY + 36, screenW, contentBottom - (toolbarY + 36));
    const dlgW = 216;
    const dlgH = 112;
    const dlgX = (width - dlgW) / 2;
    const dlgY = toolbarY + 145;
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, dlgX, dlgY, dlgW, dlgH, 12);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(params.dialogTitle, dlgX + 16, dlgY + 28);
    ctx.fillStyle = '#475569';
    ctx.font = '11px sans-serif';
    ctx.fillText(params.dialogMessage, dlgX + 16, dlgY + 52);
    ctx.fillStyle = '#4f46e5';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(params.dialogNeg.toUpperCase(), dlgX + dlgW - 86, dlgY + 92);
    ctx.fillStyle = '#e11d48';
    ctx.fillText(params.dialogPos.toUpperCase(), dlgX + dlgW - 42, dlgY + 92);
  }

  // Toast overlay
  if (params.toastMsg) {
    ctx.font = '600 10.5px sans-serif';
    const textW = Math.min(screenW - 36, ctx.measureText(params.toastMsg).width + 28);
    const toastX = (width - textW) / 2;
    const toastY = contentBottom - 42;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    drawRoundedRect(ctx, toastX, toastY, textW, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(params.toastMsg, width / 2, toastY + 18);
    ctx.textAlign = 'left';
  }

  // Navigation bar
  const navY = screenY + screenH - navBarH;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(screenX, navY, screenW, navBarH);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('◀', screenX + 55, navY + 21);
  ctx.fillText('●', width / 2, navY + 21);
  ctx.fillText('■', screenX + screenW - 55, navY + 21);
  ctx.textAlign = 'left';

  ctx.restore();

  return canvas.toDataURL('image/png');
}
