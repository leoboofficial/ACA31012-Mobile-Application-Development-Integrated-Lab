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

interface ParsedXmlTag {
  tagName: string;
  attrs: string;
  isClosing: boolean;
  isSelfClosing: boolean;
}

function scanXmlTags(cleaned: string): { tags: ParsedXmlTag[]; error: string | null } {
  const tags: ParsedXmlTag[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const openIdx = cleaned.indexOf('<', i);
    if (openIdx === -1) break;

    let j = openIdx + 1;
    let quote: '"' | "'" | null = null;
    let foundClose = false;

    while (j < cleaned.length) {
      const ch = cleaned[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '>') {
          foundClose = true;
          break;
        }
      }
      j++;
    }

    if (!foundClose) {
      return { tags, error: 'Unclosed XML tag (missing ">").' };
    }

    const inside = cleaned.slice(openIdx + 1, j).trim();
    i = j + 1;

    if (!inside || inside.startsWith('!') || inside.startsWith('?')) {
      continue;
    }

    if (inside.startsWith('/')) {
      const tagName = inside.slice(1).trim();
      tags.push({
        tagName,
        attrs: '',
        isClosing: true,
        isSelfClosing: false,
      });
    } else {
      const isSelfClosing = inside.endsWith('/');
      const body = (isSelfClosing ? inside.slice(0, -1) : inside).trim();
      const firstWs = body.search(/\s/);
      const tagName = firstWs === -1 ? body : body.slice(0, firstWs);
      const attrs = firstWs === -1 ? '' : body.slice(firstWs + 1).trim();

      tags.push({
        tagName,
        attrs,
        isClosing: false,
        isSelfClosing,
      });
    }
  }

  return { tags, error: null };
}

function cleanXml(xml: string): string {
  return xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .trim();
}

export function extractXmlWidgets(xml: string): XmlWidget[] {
  if (!xml || !xml.trim()) return [];
  const cleaned = cleanXml(xml);
  const { tags } = scanXmlTags(cleaned);
  const widgets: XmlWidget[] = [];

  for (const tag of tags) {
    if (tag.isClosing || !tag.tagName) continue;
    const fullTag = tag.tagName;
    const attrs = tag.attrs;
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
  const cleaned = cleanXml(xml);
  const { tags } = scanXmlTags(cleaned);
  const items: XmlMenuItem[] = [];

  for (const tag of tags) {
    if (tag.isClosing || tag.tagName !== 'item') continue;
    const id = normalizeId(getAttr(tag.attrs, 'android:id'));
    const title = getAttr(tag.attrs, 'android:title');
    if (id || title) {
      items.push({ id, title: title || id });
    }
  }
  return items;
}

export function validateXmlStructure(xml: string, fileName: string): string | null {
  const cleaned = cleanXml(xml);

  if (!cleaned) {
    return `${fileName}: XML layout file is empty.`;
  }

  const { tags, error } = scanXmlTags(cleaned);
  if (error) {
    return `${fileName}: ${error}`;
  }

  const stack: string[] = [];
  for (const tag of tags) {
    if (tag.isSelfClosing) {
      continue;
    }
    if (tag.isClosing) {
      const top = stack.pop();
      if (!top) {
        return `${fileName}: Unexpected closing tag </${tag.tagName}>.`;
      }
      if (top !== tag.tagName) {
        return `${fileName}: Mismatched closing tag </${tag.tagName}> (expected </${top}>).`;
      }
    } else {
      if (!tag.tagName || !/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(tag.tagName)) {
        return `${fileName}: Invalid XML tag <${tag.tagName}>.`;
      }
      stack.push(tag.tagName);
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
