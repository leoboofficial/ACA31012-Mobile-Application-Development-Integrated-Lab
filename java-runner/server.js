const express = require('express');
const cors = require('cors');
const { exec, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { createDbRouter } = require('./dbRoutes');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

class SimpleQueue {
  constructor(concurrency = 1) {
    this.concurrency = concurrency;
    this.active = 0;
    this.queue = [];
  }

  add(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.next();
    });
  }

  next() {
    if (this.active >= this.concurrency || this.queue.length === 0) return;
    this.active++;
    const { fn, resolve, reject } = this.queue.shift();
    Promise.resolve()
      .then(fn)
      .then(resolve, reject)
      .finally(() => {
        this.active--;
        this.next();
      });
  }
}

const executionQueue = new SimpleQueue(1);
const API_SECRET = process.env.API_SECRET || 'MY_SECURE_LAB_KEY_123';

const JAVA_HOME_BIN = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin') : '';
const SANDBOX_PATH = [
  JAVA_HOME_BIN,
  '/opt/java/openjdk/bin',
  '/opt/kotlinc/bin',
  '/usr/local/bin',
  '/usr/bin',
  '/bin',
]
  .filter(Boolean)
  .join(':');

function checkCommand(cmd) {
  try {
    execSync(`PATH="${SANDBOX_PATH}:$PATH" command -v ${cmd}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const HAS_JAVAC = checkCommand('javac');
const HAS_KOTLIN = checkCommand('kotlinc');
const HAS_XMLLINT = checkCommand('xmllint');

const HAS_SUPABASE = Boolean((process.env.SUPABASE_URL || '').trim() && (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim());

app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'MobileLabPro Android Execution Runner & Database API',
    course: 'ACA31012 Mobile Application Development',
    jdk: 'Eclipse Temurin OpenJDK 17',
    javacEnabled: HAS_JAVAC,
    kotlinEnabled: HAS_KOTLIN,
    xmlValidatorEnabled: HAS_XMLLINT,
    supabaseEnabled: HAS_SUPABASE,
    androidHarness: true,
    timestamp: new Date().toISOString(),
  });
});

app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

app.use('/api/db', createDbRouter({ API_SECRET }));

function checkAuth(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== API_SECRET) {
    return res.status(403).json({ error: 'Unauthorized: Invalid API key' });
  }
  next();
}

function parseProjectFiles(rawCode) {
  const regex = /^\/\/\s*===\s*FILE:\s*(.+?)\s*===\s*$/gm;
  const matches = [];
  let m;
  while ((m = regex.exec(rawCode)) !== null) {
    matches.push({ name: m[1].trim(), index: m.index, headerLength: m[0].length });
  }
  if (matches.length === 0) {
    return [{ name: 'Main.java', content: rawCode }];
  }
  const files = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const start = cur.index + cur.headerLength;
    const end = i + 1 < matches.length ? matches[i + 1].index : rawCode.length;
    files.push({
      name: cur.name,
      content: rawCode.slice(start, end).replace(/^\r?\n/, '').trimEnd(),
    });
  }
  return files;
}

function cleanXml(xml) {
  return String(xml || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .trim();
}

function scanXmlTags(cleaned) {
  const tags = [];
  let i = 0;

  while (i < cleaned.length) {
    const openIdx = cleaned.indexOf('<', i);
    if (openIdx === -1) break;

    let j = openIdx + 1;
    let quote = null;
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
      tags.push({
        tagName: inside.slice(1).trim(),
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

function validateXmlTags(xml, fileName) {
  const cleaned = cleanXml(xml);
  if (!cleaned) return `${fileName}: XML file is empty.`;

  const { tags, error } = scanXmlTags(cleaned);
  if (error) return `${fileName}: ${error}`;

  const stack = [];
  for (const tag of tags) {
    if (tag.isSelfClosing) continue;
    if (tag.isClosing) {
      const top = stack.pop();
      if (!top) return `${fileName}: Unexpected closing tag </${tag.tagName}>.`;
      if (top !== tag.tagName) return `${fileName}: Mismatched closing tag </${tag.tagName}> (expected </${top}>).`;
    } else {
      if (!tag.tagName || !/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(tag.tagName)) {
        return `${fileName}: Invalid XML tag <${tag.tagName}>.`;
      }
      stack.push(tag.tagName);
    }
  }
  if (stack.length > 0) return `${fileName}: Unclosed XML tag <${stack[stack.length - 1]}>.`;
  return null;
}

function extractXmlMeta(xmlFiles) {
  const ids = new Map();
  const widgets = [];
  let idCounter = 0x7f080001;

  for (const xf of xmlFiles) {
    const isMainLayout = xf.name.toLowerCase() === 'activity_main.xml';
    const { tags } = scanXmlTags(cleanXml(xf.content));
    for (const t of tags) {
      if (t.isClosing || !t.tagName) continue;
      const fullTag = t.tagName;
      const attrs = t.attrs;
      const shortTag = fullTag.includes('.') ? fullTag.split('.').pop() : fullTag;
      const idMatch = attrs.match(/android:id\s*=\s*"@\+?id\/([^"]+)"/i);
      const id = idMatch ? idMatch[1].trim() : '';
      if (id && !ids.has(id)) {
        ids.set(id, idCounter++);
      }
      const textMatch = attrs.match(/android:text\s*=\s*"([^"]*)"/i);
      const hintMatch = attrs.match(/android:hint\s*=\s*"([^"]*)"/i);
      const onClickMatch = attrs.match(/android:onClick\s*=\s*"([^"]*)"/i);
      const checkedMatch = attrs.match(/android:checked\s*=\s*"([^"]*)"/i);
      if (isMainLayout || xf.name.toLowerCase().includes('fragment_input')) {
        widgets.push({
          tag: shortTag,
          id,
          idNum: id ? ids.get(id) : 0,
          text: textMatch ? textMatch[1] : '',
          hint: hintMatch ? hintMatch[1] : '',
          onClick: onClickMatch ? onClickMatch[1] : '',
          checked: checkedMatch ? checkedMatch[1].toLowerCase() === 'true' : false,
        });
      }
    }
  }
  return { ids, widgets };
}

function writeAndroidShim(workDir, pkgName, xmlFiles, xmlMeta, extraRPackages = [], extraRefs = { ids: [], menus: [], drawables: [] }) {
  const write = (relPath, content) => {
    const full = path.join(workDir, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf-8');
  };

  // Generate R.java inside user package (plus any explicitly imported *.R packages)
  const mergedIds = new Map(xmlMeta.ids.entries());
  let extraIdCounter = 0x7f081000;
  for (const refId of extraRefs.ids || []) {
    if (refId && !mergedIds.has(refId)) {
      mergedIds.set(refId, extraIdCounter++);
    }
  }
  const idFields = Array.from(mergedIds.entries())
    .map(([k, v]) => `        public static final int ${k.replace(/[^A-Za-z0-9_]/g, '_')} = ${v};`)
    .join('\n');

  const layoutNames = xmlFiles
    .filter((f) => !/manifest/i.test(f.name) && !/menu/i.test(f.name))
    .map((f) => f.name.toLowerCase().replace(/\.xml$/, '').replace(/\(land\)/, '').replace(/[^a-z0-9_]/g, '_'))
    .filter(Boolean);
  const uniqueLayouts = Array.from(new Set(['activity_main', 'activity_second', 'fragment_input', 'fragment_result', ...layoutNames]));
  const layoutFields = uniqueLayouts
    .map((n, idx) => `        public static final int ${n} = ${0x7f0a0001 + idx};`)
    .join('\n');

  const menuXmlNames = xmlFiles
    .filter((f) => /menu/i.test(f.name))
    .map((f) => f.name.toLowerCase().replace(/\.xml$/, '').replace(/[^a-z0-9_]/g, '_'))
    .filter(Boolean);
  const uniqueMenus = Array.from(new Set(['main_menu', 'Main_Menu', 'my_menu', ...menuXmlNames, ...(extraRefs.menus || [])]));
  const menuFields = uniqueMenus
    .map((n, idx) => `        public static final int ${n.replace(/[^A-Za-z0-9_]/g, '_')} = ${0x7f0c0001 + idx};`)
    .join('\n');

  const uniqueDrawables = Array.from(new Set(['ic_launcher_foreground', 'ic_launcher_background', ...(extraRefs.drawables || [])]));
  const drawableFields = uniqueDrawables
    .map((n, idx) => `        public static final int ${n.replace(/[^A-Za-z0-9_]/g, '_')} = ${0x7f070001 + idx};`)
    .join('\n');

  const rPackages = new Set();
  rPackages.add(pkgName || '');
  for (const ep of extraRPackages) {
    if (ep) rPackages.add(ep);
  }
  const rTargets = Array.from(rPackages);
  for (const rPkg of rTargets) {
    const pkgPrefix = rPkg ? `package ${rPkg};\n` : '';
    const rRel = rPkg ? path.join(...rPkg.split('.'), 'R.java') : 'R.java';
    write(
      rRel,
      `${pkgPrefix}
public final class R {
    public static final class id {
${idFields || '        public static final int fragment_container = 0x7f080001;'}
        public static final int fragment_container_default = 0x7f089999;
    }
    public static final class layout {
${layoutFields}
    }
    public static final class menu {
${menuFields}
    }
    public static final class drawable {
${drawableFields}
    }
    public static final class string {
        public static final int app_name = 0x7f0f0001;
    }
}
`
    );
  }

  // Android SDK Shim Classes
  write(
    'android/os/Bundle.java',
    `package android.os;
import java.util.HashMap;
import java.util.Map;
public class Bundle {
    private final Map<String, Object> data = new HashMap<>();
    public void putInt(String k, int v) { data.put(k, v); }
    public int getInt(String k, int def) { Object v = data.get(k); return v instanceof Number ? ((Number)v).intValue() : def; }
    public int getInt(String k) { return getInt(k, 0); }
    public void putString(String k, String v) { data.put(k, v); }
    public String getString(String k) { Object v = data.get(k); return v != null ? v.toString() : null; }
}
`
  );

  write(
    'android/content/Context.java',
    `package android.content;
public class Context {
    public Context getApplicationContext() { return this; }
}
`
  );

  write(
    'android/content/DialogInterface.java',
    `package android.content;
public interface DialogInterface {
    void cancel();
    void dismiss();
    interface OnClickListener {
        void onClick(DialogInterface dialog, int which);
    }
}
`
  );

  write(
    'android/content/Intent.java',
    `package android.content;
import java.util.HashMap;
import java.util.Map;
public class Intent {
    public Class<?> targetClass;
    private final Map<String, Object> extras = new HashMap<>();
    public Intent() {}
    public Intent(Context ctx, Class<?> cls) { this.targetClass = cls; }
    public Intent putExtra(String k, int v) { extras.put(k, v); return this; }
    public Intent putExtra(String k, String v) { extras.put(k, v); return this; }
    public Intent putExtra(String k, double v) { extras.put(k, v); return this; }
    public int getIntExtra(String k, int def) { Object v = extras.get(k); return v instanceof Number ? ((Number)v).intValue() : def; }
    public String getStringExtra(String k) { Object v = extras.get(k); return v != null ? v.toString() : null; }
}
`
  );

  write(
    'android/view/View.java',
    `package android.view;
public class View {
    public int id;
    public String xmlOnClick = "";
    public OnClickListener clickListener;
    public interface OnClickListener { void onClick(View v); }
    public void setOnClickListener(OnClickListener l) { this.clickListener = l; }
    public <T extends View> T findViewById(int id) { return android.app.Activity.lookupGlobal(id); }
    public void setPadding(int l, int t, int r, int b) {}
    public int visibility = 0;
    public void setVisibility(int v) { this.visibility = v; }
    public int getVisibility() { return visibility; }
    public static final int VISIBLE = 0;
    public static final int INVISIBLE = 4;
    public static final int GONE = 8;
}
`
  );

  write(
    'android/view/Menu.java',
    `package android.view;
public interface Menu {}
`
  );
  write(
    'android/view/MenuInflater.java',
    `package android.view;
public class MenuInflater {
    public void inflate(int menuRes, Menu menu) {}
}
`
  );
  write(
    'android/view/MenuItem.java',
    `package android.view;
public interface MenuItem {
    int getItemId();
}
`
  );
  write(
    'android/view/LayoutInflater.java',
    `package android.view;
public class LayoutInflater {
    public View inflate(int res, ViewGroup root, boolean attach) { return new View(); }
}
`
  );
  write(
    'android/view/ViewGroup.java',
    `package android.view;
public class ViewGroup extends View {}
`
  );

  write(
    'android/text/Editable.java',
    `package android.text;
import android.widget.TextView;
public class Editable implements CharSequence {
    private String value;
    private final TextView owner;
    public Editable(String v) { this(v, null); }
    public Editable(String v, TextView owner) {
        this.value = v == null ? "" : v;
        this.owner = owner;
    }
    public void clear() {
        this.value = "";
        if (this.owner != null) this.owner.setText("");
    }
    @Override public char charAt(int index) { return value.charAt(index); }
    @Override public int length() { return value.length(); }
    @Override public CharSequence subSequence(int start, int end) { return value.subSequence(start, end); }
    @Override public String toString() { return value; }
}
`
  );

  write(
    'android/widget/TextView.java',
    `package android.widget;
import android.view.View;
import android.text.Editable;
public class TextView extends View {
    protected String textValue = "";
    public static final java.util.List<String> OUTPUT_LOG = new java.util.ArrayList<>();
    public TextView() {}
    public Editable getText() { return new Editable(textValue, this); }
    public void setText(CharSequence s) {
        this.textValue = s == null ? "" : s.toString();
        OUTPUT_LOG.add(this.textValue);
    }
    public void setText(int resId) { setText(String.valueOf(resId)); }
    public String getTextValue() { return textValue; }
}
`
  );

  write(
    'android/widget/EditText.java',
    `package android.widget;
public class EditText extends TextView {
    @Override
    public void setText(CharSequence s) {
        this.textValue = s == null ? "" : s.toString();
    }
}
`
  );

  write(
    'android/widget/Button.java',
    `package android.widget;
public class Button extends TextView {}
`
  );

  write(
    'android/widget/CompoundButton.java',
    `package android.widget;
public class CompoundButton extends Button {
    private boolean checked = false;
    public boolean isChecked() { return checked; }
    public void setChecked(boolean c) { this.checked = c; }
}
`
  );

  write(
    'android/widget/CheckBox.java',
    `package android.widget;
public class CheckBox extends CompoundButton {}
`
  );

  write(
    'android/widget/RadioButton.java',
    `package android.widget;
public class RadioButton extends CompoundButton {}
`
  );

  write(
    'android/widget/Switch.java',
    `package android.widget;
public class Switch extends CompoundButton {}
`
  );

  write(
    'android/widget/RadioGroup.java',
    `package android.widget;
import android.view.View;
public class RadioGroup extends View {
    public int checkedId = -1;
    public OnCheckedChangeListener changeListener;
    public interface OnCheckedChangeListener {
        void onCheckedChanged(RadioGroup group, int checkedId);
    }
    public void setOnCheckedChangeListener(OnCheckedChangeListener l) { this.changeListener = l; }
    public int getCheckedRadioButtonId() { return checkedId; }
    public void check(int id) {
        this.checkedId = id;
        if (changeListener != null) changeListener.onCheckedChanged(this, id);
    }
}
`
  );

  write(
    'android/widget/Toast.java',
    `package android.widget;
import android.content.Context;
public class Toast {
    public static final int LENGTH_SHORT = 0;
    public static final int LENGTH_LONG = 1;
    public static final java.util.List<String> TOAST_LOG = new java.util.ArrayList<>();
    private final String msg;
    private Toast(String m) { this.msg = m; }
    public static Toast makeText(Context c, CharSequence m, int d) {
        return new Toast(m == null ? "" : m.toString());
    }
    public void show() {
        TOAST_LOG.add("Toast: " + msg);
    }
}
`
  );

  write(
    'android/widget/DatePicker.java',
    `package android.widget;
public class DatePicker {}
`
  );
  write(
    'android/widget/ImageView.java',
    `package android.widget;
import android.view.View;
public class ImageView extends View {}
`
  );

  write(
    'android/app/DatePickerDialog.java',
    `package android.app;
import android.content.Context;
import android.widget.DatePicker;
public class DatePickerDialog {
    public interface OnDateSetListener {
        void onDateSet(DatePicker view, int year, int month, int dayOfMonth);
    }
    public DatePickerDialog(Context ctx, OnDateSetListener l, int y, int m, int d) {}
    public void show() {}
}
`
  );

  write(
    'android/app/Dialog.java',
    `package android.app;
import android.content.Context;
import android.content.DialogInterface;
public class Dialog implements DialogInterface {
    public Dialog() {}
    public Dialog(Context ctx) {}
    public void show() {}
    @Override public void cancel() {}
    @Override public void dismiss() {}
}
`
  );

  write(
    'android/app/AlertDialog.java',
    `package android.app;
import android.content.Context;
import android.content.DialogInterface;
public class AlertDialog extends Dialog {
    public static String LAST_ALERT = "";
    private final String title;
    private final String message;
    private final String pos;
    private final String neg;
    private AlertDialog(String t, String m, String p, String n) {
        this.title = t; this.message = m; this.pos = p; this.neg = n;
    }
    @Override
    public void show() {
        String buttons = neg != null && !neg.isEmpty() ? " [" + pos + "/" + neg + "]" : "";
        LAST_ALERT = (title != null && !title.isEmpty() ? title + " - " : "") + message + buttons;
    }
    public static class Builder {
        private String title = "Alert";
        private String message = "";
        private String pos = "OK";
        private String neg = "";
        public Builder(Context ctx) {}
        public Builder setTitle(CharSequence t) { this.title = String.valueOf(t); return this; }
        public Builder setMessage(CharSequence m) { this.message = String.valueOf(m); return this; }
        public Builder setCancelable(boolean c) { return this; }
        public Builder setPositiveButton(CharSequence text, DialogInterface.OnClickListener l) { this.pos = String.valueOf(text); return this; }
        public Builder setNegativeButton(CharSequence text, DialogInterface.OnClickListener l) { this.neg = String.valueOf(text); return this; }
        public AlertDialog create() { return new AlertDialog(title, message, pos, neg); }
        public AlertDialog show() { AlertDialog d = create(); d.show(); return d; }
    }
}
`
  );

  write(
    'android/app/Activity.java',
    `package android.app;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import android.view.View;
import android.widget.*;
import java.util.*;

public class Activity extends Context {
    public static final Map<Integer, View> REGISTRY = new LinkedHashMap<>();
    public static Intent LAST_INTENT = null;
    public static boolean FINISHED = false;
    protected Intent intent = new Intent();

    public static <T extends View> T lookupGlobal(int id) {
        View v = REGISTRY.get(id);
        return (T) v;
    }

    protected void onCreate(Bundle savedInstanceState) {}
    public void setContentView(int layoutResID) {}
    public <T extends View> T findViewById(int id) { return (T) REGISTRY.get(id); }
    public Intent getIntent() { return intent; }
    public void setIntent(Intent i) { this.intent = i; }
    public void startActivity(Intent i) { LAST_INTENT = i; }
    public void finish() { FINISHED = true; }
    public void onBackPressed() {}
    public MenuInflater getMenuInflater() { return new MenuInflater(); }
    public boolean onCreateOptionsMenu(Menu menu) { return true; }
    public boolean onOptionsItemSelected(MenuItem item) { return false; }
}
`
  );

  write(
    'androidx/appcompat/app/AppCompatActivity.java',
    `package androidx.appcompat.app;
import android.app.Activity;
import androidx.fragment.app.FragmentManager;
public class AppCompatActivity extends Activity {
    private final FragmentManager fm = new FragmentManager();
    public FragmentManager getSupportFragmentManager() { return fm; }
    public void setSupportActionBar(androidx.appcompat.widget.Toolbar t) {}
}
`
  );

  write(
    'androidx/appcompat/widget/Toolbar.java',
    `package androidx.appcompat.widget;
import android.view.View;
public class Toolbar extends View {}
`
  );

  write(
    'com/google/android/material/appbar/MaterialToolbar.java',
    `package com.google.android.material.appbar;
public class MaterialToolbar extends androidx.appcompat.widget.Toolbar {}
`
  );

  write(
    'androidx/appcompat/app/AlertDialog.java',
    `package androidx.appcompat.app;
import android.content.Context;
import android.content.DialogInterface;
public class AlertDialog implements DialogInterface {
    public static String LAST_ALERT = "";
    private final String title;
    private final String message;
    private final String pos;
    private final String neg;
    private AlertDialog(String t, String m, String p, String n) {
        this.title = t; this.message = m; this.pos = p; this.neg = n;
    }
    public void show() {
        LAST_ALERT = "AlertDialog: " + title + " | " + message + " [" + pos + "/" + neg + "]";
    }
    public void cancel() {}
    public void dismiss() {}

    public static class Builder {
        private String title = "Alert";
        private String message = "";
        private String pos = "OK";
        private String neg = "Cancel";
        public Builder(Context ctx) {}
        public Builder setTitle(CharSequence t) { this.title = String.valueOf(t); return this; }
        public Builder setMessage(CharSequence m) { this.message = String.valueOf(m); return this; }
        public Builder setCancelable(boolean c) { return this; }
        public Builder setPositiveButton(CharSequence text, DialogInterface.OnClickListener l) { this.pos = String.valueOf(text); return this; }
        public Builder setNegativeButton(CharSequence text, DialogInterface.OnClickListener l) { this.neg = String.valueOf(text); return this; }
        public AlertDialog create() { return new AlertDialog(title, message, pos, neg); }
        public AlertDialog show() { AlertDialog d = create(); d.show(); return d; }
    }
}
`
  );

  write(
    'androidx/fragment/app/Fragment.java',
    `package androidx.fragment.app;
import android.content.Context;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
public class Fragment {
    private Bundle args;
    public Context getContext() { return new Context(); }
    public Context requireContext() { return new Context(); }
    public android.app.Activity requireActivity() { return new android.app.Activity(); }
    public void setArguments(Bundle b) { this.args = b; }
    public Bundle getArguments() { return args; }
    public FragmentManager getParentFragmentManager() { return FragmentManager.GLOBAL; }
    public View onCreateView(LayoutInflater i, ViewGroup c, Bundle s) { return null; }
}
`
  );

  write(
    'androidx/fragment/app/DialogFragment.java',
    `package androidx.fragment.app;
import android.app.Dialog;
import android.os.Bundle;
public class DialogFragment extends Fragment {
    public Dialog onCreateDialog(Bundle savedInstanceState) { return new Dialog(requireContext()); }
    public void show(FragmentManager manager, String tag) {
        Dialog d = onCreateDialog(null);
        if (d != null) d.show();
    }
    public void dismiss() {}
}
`
  );

  write(
    'androidx/fragment/app/FragmentTransaction.java',
    `package androidx.fragment.app;
public class FragmentTransaction {
    public static Fragment LAST_FRAGMENT = null;
    public FragmentTransaction setReorderingAllowed(boolean b) { return this; }
    public FragmentTransaction add(int id, Fragment f) { LAST_FRAGMENT = f; return this; }
    public FragmentTransaction replace(int id, Fragment f) { LAST_FRAGMENT = f; return this; }
    public FragmentTransaction addToBackStack(String name) { return this; }
    public int commit() { return 0; }
}
`
  );

  write(
    'androidx/fragment/app/FragmentManager.java',
    `package androidx.fragment.app;
public class FragmentManager {
    public static final FragmentManager GLOBAL = new FragmentManager();
    public FragmentTransaction beginTransaction() { return new FragmentTransaction(); }
}
`
  );

  write(
    'androidx/activity/EdgeToEdge.java',
    `package androidx.activity;
import android.app.Activity;
public class EdgeToEdge {
    public static void enable(Activity a) {}
}
`
  );

  write(
    'androidx/core/view/ViewCompat.java',
    `package androidx.core.view;
import android.view.View;
public class ViewCompat {
    public static void setOnApplyWindowInsetsListener(View v, OnApplyWindowInsetsListener l) {}
    public interface OnApplyWindowInsetsListener {
        WindowInsetsCompat onApplyWindowInsets(View v, WindowInsetsCompat insets);
    }
}
`
  );

  write(
    'androidx/core/view/WindowInsetsCompat.java',
    `package androidx.core.view;
public class WindowInsetsCompat {
    public Insets getInsets(int mask) { return new Insets(); }
    public static final class Type { public static int systemBars() { return 1; } }
    public static final class Insets { public int left=0, top=0, right=0, bottom=0; }
}
`
  );

  // AndroidTestHarness.java: registers widgets from XML, feeds input.txt, launches MainActivity, triggers button / back / intent
  const regLines = xmlMeta.widgets
    .filter((w) => w.id)
    .map((w) => {
      let cls = 'android.view.View';
      if (w.tag === 'EditText') cls = 'android.widget.EditText';
      else if (w.tag === 'TextView') cls = 'android.widget.TextView';
      else if (w.tag === 'Button') cls = 'android.widget.Button';
      else if (w.tag === 'RadioButton') cls = 'android.widget.RadioButton';
      else if (w.tag === 'RadioGroup') cls = 'android.widget.RadioGroup';
      else if (w.tag === 'CheckBox') cls = 'android.widget.CheckBox';
      else if (w.tag === 'Switch') cls = 'android.widget.Switch';
      else if (w.tag === 'ImageView') cls = 'android.widget.ImageView';
      return `        { ${cls} w = new ${cls}(); w.id = ${w.idNum}; Activity.REGISTRY.put(${w.idNum}, w); ${
        w.tag === 'EditText' ? `editTexts.add((EditText) w);` : ''
      } ${w.tag === 'Button' ? `buttons.add((Button) w);` : ''} ${
        w.tag === 'RadioButton' ? `radioBtns.add(new Object[]{ ${w.idNum}, "${w.text.replace(/"/g, '\\"')}", "${w.id}" });` : ''
      } }`;
    })
    .join('\n');

  const firstXmlOnClick = xmlMeta.widgets.find((w) => w.tag === 'Button' && w.onClick)?.onClick || '';
  const mainClassFq = pkgName ? `${pkgName}.MainActivity` : 'MainActivity';

  write(
    'AndroidTestHarness.java',
    `import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import androidx.appcompat.app.AlertDialog;
import java.io.*;
import java.lang.reflect.*;
import java.util.*;

public class AndroidTestHarness {
    public static void main(String[] args) throws Exception {
        List<String> inputLines = new ArrayList<>();
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        String line;
        while ((line = br.readLine()) != null) inputLines.add(line.trim());

        List<EditText> editTexts = new ArrayList<>();
        List<Button> buttons = new ArrayList<>();
        List<Object[]> radioBtns = new ArrayList<>();

${regLines}

        // Launch MainActivity (uses reflection + setAccessible so package-private MainActivity also works)
        Class<?> actCls = Class.forName("${mainClassFq}");
        Constructor<?> actCtor = actCls.getDeclaredConstructor();
        actCtor.setAccessible(true);
        Activity activity = (Activity) actCtor.newInstance();
        Method onCreate = findMethod(activity.getClass(), "onCreate", Bundle.class);
        if (onCreate != null) {
            onCreate.setAccessible(true);
            onCreate.invoke(activity, (Object) null);
        }

        // Populate EditTexts from input lines
        for (int i = 0; i < editTexts.size() && i < inputLines.size(); i++) {
            editTexts.get(i).setText(inputLines.get(i));
        }

        // Check RadioButton matching input line if RadioGroup exists
        for (View v : Activity.REGISTRY.values()) {
            if (v instanceof RadioGroup && inputLines.size() > 0) {
                String choice = inputLines.get(0);
                for (Object[] rb : radioBtns) {
                    if (String.valueOf(rb[1]).equalsIgnoreCase(choice) || String.valueOf(rb[2]).equalsIgnoreCase(choice)) {
                        ((RadioGroup) v).check((Integer) rb[0]);
                        break;
                    }
                }
            }
        }

        // Trigger BACK if specified in input
        boolean backPressed = inputLines.stream().anyMatch(s -> s.equalsIgnoreCase("BACK"));
        if (backPressed) {
            activity.onBackPressed();
            if (!AlertDialog.LAST_ALERT.isEmpty()) {
                System.out.println(AlertDialog.LAST_ALERT);
                return;
            }
        }

        // Trigger Button click listeners or XML android:onClick
        boolean clicked = false;
        for (Button btn : buttons) {
            if (btn.clickListener != null) {
                btn.clickListener.onClick(btn);
                clicked = true;
            }
        }
        String xmlClickMethod = "${firstXmlOnClick}";
        if (!clicked && !xmlClickMethod.isEmpty()) {
            Method m = findMethod(activity.getClass(), xmlClickMethod, View.class);
            if (m != null) {
                m.setAccessible(true);
                m.invoke(activity, buttons.isEmpty() ? new View() : buttons.get(0));
            }
        }

        // Check SecondActivity Intent transition
        if (Activity.LAST_INTENT != null && Activity.LAST_INTENT.targetClass != null) {
            Object sec = Activity.LAST_INTENT.targetClass.getDeclaredConstructor().newInstance();
            if (sec instanceof Activity) {
                ((Activity) sec).setIntent(Activity.LAST_INTENT);
                Method secCreate = findMethod(sec.getClass(), "onCreate", Bundle.class);
                if (secCreate != null) {
                    secCreate.setAccessible(true);
                    secCreate.invoke(sec, (Object) null);
                }
            }
            if (!TextView.OUTPUT_LOG.isEmpty()) {
                System.out.println("SecondActivity: " + TextView.OUTPUT_LOG.get(TextView.OUTPUT_LOG.size() - 1));
                return;
            }
        }

        if (!Toast.TOAST_LOG.isEmpty()) {
            System.out.println(Toast.TOAST_LOG.get(Toast.TOAST_LOG.size() - 1));
            return;
        }
        if (!android.app.AlertDialog.LAST_ALERT.isEmpty()) {
            System.out.println(android.app.AlertDialog.LAST_ALERT);
            return;
        }
        if (!AlertDialog.LAST_ALERT.isEmpty()) {
            System.out.println(AlertDialog.LAST_ALERT);
            return;
        }
        if (!TextView.OUTPUT_LOG.isEmpty()) {
            System.out.println(TextView.OUTPUT_LOG.get(TextView.OUTPUT_LOG.size() - 1));
            return;
        }
    }

    private static Method findMethod(Class<?> cls, String name, Class<?>... params) {
        Class<?> cur = cls;
        while (cur != null) {
            try { return cur.getDeclaredMethod(name, params); }
            catch (NoSuchMethodException e) { cur = cur.getSuperclass(); }
        }
        return null;
    }
}
`
  );
}

app.post('/execute', checkAuth, async (req, res) => {
  const { code, input, expectedOutput } = req.body;
  if (!code) {
    return res.status(400).json({ error: 'No code provided' });
  }

  executionQueue.add(async () => {
    return new Promise((resolve) => {
      const runId = Date.now() + '_' + Math.floor(Math.random() * 10000);
      const workDir = path.join('/tmp', runId);

      try {
        fs.mkdirSync(workDir, { recursive: true });
        const files = parseProjectFiles(code);
        const isAndroid =
          files.length > 1 ||
          files.some((f) => f.name.toLowerCase().endsWith('.xml')) ||
          /AppCompatActivity|Fragment|setContentView|AlertDialog|RadioGroup|Toast\.makeText/.test(code);

        if (!isAndroid) {
          // Standard single-file Java console execution
          const classMatch = code.match(/public\s+class\s+([A-Za-z0-9_]+)/);
          const className = classMatch ? classMatch[1] : 'Main';
          fs.writeFileSync(path.join(workDir, `${className}.java`), code, 'utf-8');
          fs.writeFileSync(path.join(workDir, 'input.txt'), input || '', 'utf-8');

          try { execSync(`chown -R sandbox:sandbox ${workDir}`); } catch {}

          if (!HAS_JAVAC) {
            try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
            return resolve(res.status(501).json({
              error: 'javac compiler not available in container PATH; use built-in engine.',
            }));
          }

          const command = `su sandbox -c "export PATH='${SANDBOX_PATH}' && cd '${workDir}' && javac ${className}.java && timeout 5s java ${className} < input.txt"`;
          exec(command, { timeout: 8000 }, (error, stdout, stderr) => {
            const actualOutput = (stdout || '').trim();
            const compileErr = (stderr || '').trim();
            try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}

            if (compileErr) {
              return resolve(res.json({ passed: false, isError: true, log: 'Compilation / Runtime Error:\n' + compileErr, actualOutput }));
            }
            if (error) {
              const isTimeout = error.code === 124 || Boolean(error.killed);
              return resolve(res.json({
                passed: false,
                isError: true,
                isTimeout,
                log: isTimeout ? 'Execution Timed Out (exceeded 5s limit).' : error.message,
                actualOutput,
              }));
            }
            const expected = (expectedOutput || '').trim();
            const passed = expected.length > 0 ? actualOutput === expected : true;
            return resolve(res.json({
              passed,
              isError: false,
              actualOutput,
              log: passed ? 'PASSED' : `FAILED\nExpected:\n${expected}\nGot:\n${actualOutput}`,
            }));
          });
          return;
        }

        // Android multi-file XML + Java/Kotlin execution
        const xmlFiles = files.filter((f) => f.name.toLowerCase().endsWith('.xml'));
        for (const xf of xmlFiles) {
          const err = validateXmlTags(xf.content, xf.name);
          if (err) {
            try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
            return resolve(res.json({ passed: false, isError: true, log: 'XML Resource Error:\n' + err, actualOutput: '' }));
          }
          fs.writeFileSync(path.join(workDir, xf.name), xf.content, 'utf-8');
        }

        const codeFiles = files.filter((f) => f.name.toLowerCase().endsWith('.java') || f.name.toLowerCase().endsWith('.kt'));
        let detectedPkg = '';
        for (const cf of codeFiles) {
          const pkgMatch = cf.content.match(/^\s*package\s+([A-Za-z0-9_.]+)/m);
          if (pkgMatch && !detectedPkg) detectedPkg = pkgMatch[1];
        }

        for (const cf of codeFiles) {
          const pkgMatch = cf.content.match(/^\s*package\s+([A-Za-z0-9_.]+)/m);
          const subDir = pkgMatch ? path.join(...pkgMatch[1].split('.')) : '';
          const dest = path.join(workDir, subDir, cf.name);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, cf.content, 'utf-8');
        }

        const importedRPackages = [];
        for (const cf of codeFiles) {
          const rMatches = cf.content.matchAll(/^\s*import\s+([A-Za-z0-9_.]+)\.R\s*;?/gm);
          for (const rm of rMatches) {
            if (rm[1]) importedRPackages.push(rm[1]);
          }
        }

        const extraRefs = { ids: [], menus: [], drawables: [] };
        for (const cf of codeFiles) {
          for (const m of cf.content.matchAll(/R\.id\.([A-Za-z0-9_]+)/g)) extraRefs.ids.push(m[1]);
          for (const m of cf.content.matchAll(/R\.menu\.([A-Za-z0-9_]+)/g)) extraRefs.menus.push(m[1]);
          for (const m of cf.content.matchAll(/R\.drawable\.([A-Za-z0-9_]+)/g)) extraRefs.drawables.push(m[1]);
        }

        const xmlMeta = extractXmlMeta(xmlFiles);
        writeAndroidShim(workDir, detectedPkg, xmlFiles, xmlMeta, importedRPackages, extraRefs);
        fs.writeFileSync(path.join(workDir, 'input.txt'), input || '', 'utf-8');

        try { execSync(`chown -R sandbox:sandbox ${workDir}`); } catch {}

        const hasKotlinFiles = codeFiles.some((f) => f.name.toLowerCase().endsWith('.kt'));
        if (hasKotlinFiles && !HAS_KOTLIN) {
          try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
          return resolve(res.status(501).json({
            error: 'Kotlin compiler (kotlinc) not installed in container; use built-in emulator engine.',
          }));
        }

        if (!HAS_JAVAC) {
          try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
          return resolve(res.status(501).json({
            error: 'javac compiler not available in container PATH; use built-in emulator engine.',
          }));
        }

        const runScriptLines = [
          '#!/bin/sh',
          `export PATH="${SANDBOX_PATH}"`,
          `cd "${workDir}" || exit 1`,
        ];

        if (hasKotlinFiles) {
          runScriptLines.push(
            `kotlinc $(find . -name '*.kt' -o -name '*.java') -d . || exit 1`,
            `find . -name '*.java' > _java_sources.txt`,
            `javac -encoding UTF-8 -cp . @_java_sources.txt || exit 1`,
            `timeout 5s kotlin -cp . AndroidTestHarness < input.txt`
          );
        } else {
          runScriptLines.push(
            `find . -name '*.java' > _java_sources.txt`,
            `javac -encoding UTF-8 @_java_sources.txt || exit 1`,
            `timeout 5s java AndroidTestHarness < input.txt`
          );
        }

        const runScriptPath = path.join(workDir, '_run.sh');
        fs.writeFileSync(runScriptPath, runScriptLines.join('\n') + '\n', { mode: 0o755 });
        try { execSync(`chown -R sandbox:sandbox ${workDir}`); } catch {}

        const command = `su sandbox -c "sh '${runScriptPath}'"`;

        const execTimeoutMs = hasKotlinFiles ? 25000 : 15000;
        exec(command, { cwd: workDir, timeout: execTimeoutMs }, (error, stdout, stderr) => {
          const actualOutput = (stdout || '').trim();
          const compileErr = (stderr || '').trim();
          try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}

          if (error && compileErr) {
            return resolve(res.json({ passed: false, isError: true, log: 'Android Build / Runtime Error:\n' + compileErr, actualOutput }));
          }
          if (error) {
            const isTimeout = error.code === 124 || Boolean(error.killed);
            return resolve(res.json({
              passed: false,
              isError: true,
              isTimeout,
              log: isTimeout ? 'Execution Timed Out (exceeded 5s limit).' : `Execution Error:\n${error.message}`,
              actualOutput,
            }));
          }

          const expected = (expectedOutput || '').trim();
          const passed = expected.length > 0 ? actualOutput === expected : true;
          return resolve(res.json({
            passed,
            isError: false,
            actualOutput,
            log: passed ? 'PASSED (Docker Android Harness)' : `FAILED\nExpected:\n${expected}\nGot:\n${actualOutput}`,
          }));
        });
      } catch (err) {
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
        resolve(res.status(500).json({ error: 'Execution environment error: ' + err.message }));
      }
    });
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`MobileLabPro Android execution runner listening on port ${PORT} (kotlinc: ${HAS_KOTLIN})`);
});
