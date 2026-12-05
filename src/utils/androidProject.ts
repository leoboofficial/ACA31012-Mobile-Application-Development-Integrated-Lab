export interface AndroidFile {
  name: string;
  language: 'xml' | 'java' | 'kotlin';
  content: string;
}

export interface XmlWidget {
  tag: string;
  id: string;
  text: string;
  hint: string;
  inputType: string;
  onClick: string;
  orientation: string;
  background: string;
  visibility: string;
  checked: boolean;
  guidePercent: string;
  parentId?: string;
}

export interface XmlMenuItem {
  id: string;
  title: string;
}

const FILE_HEADER_REGEX = /^\/\/\s*===\s*FILE:\s*(.+?)\s*===\s*$/gm;

export function inferLanguage(fileName: string): 'xml' | 'java' | 'kotlin' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xml')) return 'xml';
  if (lower.endsWith('.kt') || lower.endsWith('.kts')) return 'kotlin';
  return 'java';
}

export function parseAndroidFiles(rawCode: string): AndroidFile[] {
  if (!rawCode || !rawCode.trim()) {
    return [
      {
        name: 'activity_main.xml',
        language: 'xml',
        content: '',
      },
    ];
  }

  const matches: Array<{ name: string; index: number; headerLength: number }> = [];
  let match: RegExpExecArray | null;
  FILE_HEADER_REGEX.lastIndex = 0;

  while ((match = FILE_HEADER_REGEX.exec(rawCode)) !== null) {
    matches.push({
      name: match[1].trim(),
      index: match.index,
      headerLength: match[0].length,
    });
  }

  if (matches.length === 0) {
    const trimmed = rawCode.trim();
    const isXml = trimmed.startsWith('<');
    const isKotlin =
      !isXml &&
      (trimmed.includes('fun onCreate') ||
        trimmed.includes('override fun ') ||
        trimmed.includes('val ') ||
        trimmed.includes('var '));
    return [
      {
        name: isXml ? 'activity_main.xml' : isKotlin ? 'MainActivity.kt' : 'MainActivity.java',
        language: isXml ? 'xml' : isKotlin ? 'kotlin' : 'java',
        content: rawCode,
      },
    ];
  }

  const files: AndroidFile[] = [];
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const start = current.index + current.headerLength;
    const end = i + 1 < matches.length ? matches[i + 1].index : rawCode.length;
    const content = rawCode.slice(start, end).replace(/^\r?\n/, '').replace(/\s+$/, '');
    files.push({
      name: current.name,
      language: inferLanguage(current.name),
      content,
    });
  }

  return files;
}

export function serializeAndroidFiles(files: AndroidFile[]): string {
  if (files.length === 0) return '';
  return files
    .map((file) => `// === FILE: ${file.name} ===\n${file.content.replace(/\s+$/, '')}`)
    .join('\n\n');
}

function getAttr(attrs: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}\\s*=\\s*"([^"]*)"`, 'i');
  const match = attrs.match(regex);
  return match ? match[1] : '';
}

function normalizeId(rawId: string): string {
  if (!rawId) return '';
  return rawId.replace(/^@\+?id\//, '').trim();
}

export function extractXmlWidgets(xml: string): XmlWidget[] {
  if (!xml || !xml.trim()) return [];
  const widgets: XmlWidget[] = [];
  const tagRegex = /<([A-Za-z0-9_.]+)\s+([^>]*?)\/?>/g;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(xml)) !== null) {
    const fullTag = match[1];
    const attrs = match[2];
    if (fullTag.startsWith('?')) continue;

    const shortTag = fullTag.includes('.') ? fullTag.split('.').pop() || fullTag : fullTag;
    const id = normalizeId(getAttr(attrs, 'android:id'));
    const text = getAttr(attrs, 'android:text') || getAttr(attrs, 'app:title');
    const hint = getAttr(attrs, 'android:hint');
    const inputType = getAttr(attrs, 'android:inputType');
    const onClick = getAttr(attrs, 'android:onClick');
    const orientation = getAttr(attrs, 'android:orientation');
    const background = getAttr(attrs, 'android:background');
    const visibility = getAttr(attrs, 'android:visibility');
    const checked = getAttr(attrs, 'android:checked').toLowerCase() === 'true';
    const guidePercent = getAttr(attrs, 'app:layout_constraintGuide_percent');

    widgets.push({
      tag: shortTag,
      id,
      text,
      hint,
      inputType,
      onClick,
      orientation,
      background,
      visibility,
      checked,
      guidePercent,
    });
  }

  return widgets;
}

export function extractMenuItems(xml: string): XmlMenuItem[] {
  if (!xml || !xml.trim()) return [];
  const items: XmlMenuItem[] = [];
  const itemRegex = /<item\s+([^>]*?)\/?>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null) {
    const attrs = match[1];
    const id = normalizeId(getAttr(attrs, 'android:id'));
    const title = getAttr(attrs, 'android:title');
    if (id || title) {
      items.push({ id, title: title || id });
    }
  }
  return items;
}

export function validateXmlStructure(xml: string, fileName: string): string | null {
  const cleaned = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .trim();

  if (!cleaned) {
    return `${fileName}: XML layout file is empty.`;
  }

  const tagRegex = /<\/?([A-Za-z0-9_.:-]+)(?:\s+[^>]*)?(\/?)>/g;
  const stack: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(cleaned)) !== null) {
    const raw = match[0];
    const tagName = match[1];
    const isSelfClosing = match[2] === '/';
    const isClosing = raw.startsWith('</');

    if (isSelfClosing) {
      continue;
    }
    if (isClosing) {
      const top = stack.pop();
      if (!top) {
        return `${fileName}: Unexpected closing tag </${tagName}>.`;
      }
      if (top !== tagName) {
        return `${fileName}: Mismatched closing tag </${tagName}> (expected </${top}>).`;
      }
    } else {
      stack.push(tagName);
    }
  }

  if (stack.length > 0) {
    return `${fileName}: Unclosed XML tag <${stack[stack.length - 1]}>.`;
  }

  return null;
}

export function validateCodeBraces(code: string, fileName: string): string | null {
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (ch === '\\') {
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }
    if (inDoubleQuote) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      continue;
    }

    if (ch === '{') depth++;
    if (ch === '}') {
      depth--;
      if (depth < 0) {
        return `${fileName}: Unexpected closing brace '}'.`;
      }
    }
  }

  if (depth !== 0) {
    return `${fileName}: Unclosed brace '{' (${depth} missing '}').`;
  }
  return null;
}
