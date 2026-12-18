// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT

// 动效契约守卫（2026-10-15 §15 动效法立法批）——本文件是「散写时长」这一整类
// 缺陷的钉子，不是某个动画的钉值。全文与判例见 docs/design/lantai-design-spec.md §15。
//
// 病灶（立法前实测）：全仓 54 处 `animation:`/`transition:` 带**字面时长**，
// 同一种动作（浮层递出）在六个文件里写成 0.14s / 0.15s / 0.16s / 0.18s / 0.24s
// 五个值；两条 `var(--pp-grow-dur, 200ms)` / `var(--pp-grow-ease, …)` **全仓从无
// 声明**、只剩 fallback 字面量（且因回退值带逗号，paper-token-audit 的悬空扫描
// 抓不到）；相机飞行的 240 在同一个文件里写了两遍。改一处漏一处。
//
// 三条守卫：
//   ① 退役 token 不得复活（--glide / --pp-grow-*）——改名即删，不留双轨；
//   ② 三档 token 在册，且**结构性动作**必须走 token（带字面时长的声明只许落在
//      §15 登记表内：仪式/信号/环境/连续读数件）；
//   ③ 两条「跨语言镜像」必须同值：相机飞行时长（TS）↔ `--m-sheet`（CSS）、
//      `TOAST_FADE_MS`（TS）↔ `--m-sheet`（CSS）——不同步即红。

// @vitest-environment node

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPanelCss } from './helpers/panel-css';
import { readPaperSources } from './helpers/panel-source';

const SRC = join(__dirname, '..', 'src');

const TOKENS_CSS = readFileSync(join(SRC, 'app', 'tokens.css'), 'utf8');
const PANEL_CSS = readPanelCss();
const PANEL_TSX = readPaperSources();
const FOCUS_TS = readFileSync(join(SRC, 'plugins', 'builtin', 'paper-shell', 'use-paper-focus.ts'), 'utf8');
const TOAST_STORE_TS = readFileSync(join(SRC, 'state', 'toast-store.ts'), 'utf8');
const SETTINGS_CSS = readFileSync(join(SRC, 'plugins', 'builtin', 'settings-domain', 'settings-panel.css'), 'utf8');
const SETTINGS_TSX = readFileSync(join(SRC, 'plugins', 'builtin', 'settings-domain', 'SettingsPanel.tsx'), 'utf8');
const SETTINGS_INDEX_TS = readFileSync(join(SRC, 'plugins', 'builtin', 'settings-domain', 'index.ts'), 'utf8');
/** Provider 页样式（2026-11-17 技术债批 B：归属收口进产物 settings-domain）。
 *  用于守卫「跨层同选择器」：凡与页签切换权同选择器的规则，必须与切换权同层（产物），
 *  否则会被产物 CSS 按源序顶掉。 */
const PROVIDER_CSS_SHELL = readFileSync(
  join(SRC, 'plugins', 'builtin', 'settings-domain', 'provider-console.css'),
  'utf8',
);
const DOCK_TSX = readFileSync(join(SRC, 'app', 'panels', 'DockPanel.tsx'), 'utf8');
const CANVAS_NAV_INDEX_TS = readFileSync(join(SRC, 'plugins', 'builtin', 'canvas-nav', 'index.ts'), 'utf8');
const SPINE_CSS = readFileSync(join(SRC, 'plugins', 'builtin', 'canvas-nav', 'spine-rack.css'), 'utf8');
const SIDEBAR_CSS = readFileSync(join(SRC, 'plugins', 'builtin', 'canvas-nav', 'session-sidebar.css'), 'utf8');
const CANVAS_VIEW_STORE_TS = readFileSync(join(SRC, 'state', 'canvas-view-store.ts'), 'utf8');
const VIEWPORT_TS = readFileSync(join(SRC, 'plugins', 'builtin', 'paper-shell', 'use-paper-viewport.ts'), 'utf8');
const REGION_MOTION_TS = readFileSync(join(SRC, 'plugins', 'builtin', 'paper-shell', 'region-motion.ts'), 'utf8');
const DRAFT_STORE_TS = readFileSync(join(SRC, 'state', 'draft-sheet-store.ts'), 'utf8');
const DRAFT_CSS = readFileSync(join(SRC, 'plugins', 'builtin', 'paper-shell', 'draft-sheet.css'), 'utf8');
const FOLIO_CSS = readFileSync(join(SRC, 'plugins', 'builtin', 'paper-shell', 'paper-folio.css'), 'utf8');

/** 剥 CSS 注释（病灶史注释里点名选择器是留痕，不是使用）——本文件 CSS 断言走它。 */
const stripCssComments = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '');

function allCssFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...allCssFiles(p));
    else if (name.endsWith('.css')) out.push(p);
  }
  return out;
}

/** 取 token 的字面秒数（`--m-sheet: 0.26s cubic-bezier(…)` → 0.26）。 */
function tokenSeconds(name: string): number {
  const m = new RegExp(String.raw`--${name}:\s*([\d.]+)s\b`).exec(TOKENS_CSS);
  expect(m, `tokens.css 缺 --${name}`).not.toBeNull();
  return Number((m as RegExpExecArray)[1]);
}

/** §15 登记表 A：**仪式 / 信号 / 环境**动画——各有自有节拍，不受三档约束。
 *  新增任何一条都必须同批进 §15（未登记 = 散写，本测即红）。 */
const REGISTERED_ANIMATIONS = new Set([
  'sh-stamp', // 首页钤印按下（仪式）
  'sh-rise', // 首页列表分批升起（仪式）
  'pp-seal-draw', // 活卷卷首的朱笔划界（仪式：落笔划界的书写感）
  'pp-breathe', // 画布底缘呼吸线（环境）
  'pp-ink-live', // 落笔点/湿墨尾点/在跑折叠行 同拍呼吸（环境）
  'ss-breathe', // 侧栏运行点（环境）
  'sr-breathe', // 书脊运行点（环境）
  'pp-pulse', // 探测中脉冲（信号）
  'pp-spin', // 加载旋（信号）
  'ms-spin', // 模型列表加载旋（信号）
  'pp-trace-pulse', // 溯源落点一拍即散（信号）
  'pp-hint-fade', // 一次性眉批 6s 自散（存活期，不是节奏）
  'sp-upd-slide', // 检查更新条游走（信号）
  // 2026-11-15 V2-P3：待题纸化卷（纸落地成卷的那一拍，与卷的落纸同档同曲线）
  'pp-draft-in',
  // 2026-11-16 改判「纸不动，字换页」：三条各管一处退场（详见规格 §15 登记行）
  'pp-draft-morph', // 天头之下那条输入面：上移 8px 淡出
  'pp-draft-folio-out', // 天头四行：升到卷首将落的位置再退（位移量由组件算，时长走 token）
  'pp-composer-rise', // 创作坞自屏幕下缘之外升起（连续位移，起点在屏外）
  // 2026-11-20 卡片引用批：夹签落进槽的那一拍（§6.1 帧 4「槽展开、已有夹签让位」的
  // 末端）。时长走 --m-ink（≤8px 的显形档），减少动效时同名只淡入——登记的是名。
  'pp-quote-settle',
  // 2026-11-17 反馈密度批 · 第三批：环境光云影（140s 一个来回）。
  // 它不属任何「一段动作」，是**世界的节拍**——140s 进不了三档 token，也不该进
  // （环境档最高只到 --m-ambient 1.6s）。登记的是名，时长在此案字面在册。
  'pp-env-drift',
]);

/** §15 登记表 B：**连续读数件**的 transition——量在连续变化，不是「一段过程」。 */
const REGISTERED_TRANSITION_PROPS = new Set([
  'width', // 墨量线/进度段：读数随 token 增长，非动作
  'background', // 状态点纸晕（0.5s 缓慢上色，读作信号不是动效）
]);

/** 承载「时长」的 token——出现即视为时长已 token 化（`--snap` = 态变轴同族）。
 *  2026-11-17 批：环境/信号档（`--m-ambient` / `--m-ambient-fast` / `--m-signal` /
 *  `--m-spin`）一并入册——这一档本来就用自有节拍，但**时长不该散写**（1.6 / 1.4 /
 *  0.8 / 0.7 / 1.5 五种字面值曾散在六个文件里，改一处漏十处）。 */
const MOTION_TOKEN =
  /^var\(--(snap|m-ink|m-sheet|m-scene|m-ease-out|m-ease-io|m-ambient|m-ambient-fast|m-signal|m-spin)\)$/;
const TIME_LITERAL = /^[\d.]+m?s$/;

/** 按**顶层**空白/逗号切 token——括号组（cubic-bezier / var / steps）各自成一个 token。 */
function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth === 0 && (ch === ' ' || ch === ',' || ch === '\t' || ch === '\n')) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** 只按**顶层逗号**切（多动画 / 多属性过渡各成一条，必须独立受判）。 */
function splitTopLevelCommas(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth === 0 && ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.filter((p) => p.trim() !== '');
}

/** 扫全仓 CSS（注释已剥——注释里提退役 token 是留病史，不是使用）。
 *  只收「带字面时长的 animation/transition」，按顶层逗号拆成单条后逐条判。 */
function literalTimingDeclarations(): { file: string; decl: string }[] {
  const out: { file: string; decl: string }[] = [];
  for (const file of allCssFiles(SRC)) {
    const stripped = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const raw of stripped.split(';')) {
      const decl = raw
        .slice(raw.lastIndexOf('{') + 1)
        .replace(/\s+/g, ' ')
        .trim();
      const m = /^(animation|transition)\s*:\s*(.*)$/.exec(decl);
      if (!m) continue;
      for (const part of splitTopLevelCommas(m[2])) {
        const norm = part.replace(/\s+/g, ' ').trim();
        if (!norm || !/\b[\d.]+m?s\b/.test(norm)) continue;
        out.push({ file: file.replace(SRC, 'src'), decl: `${m[1]}: ${norm}` });
      }
    }
  }
  return out;
}

/** 判一条（单动画/单过渡）声明：时长是否已 token 化。
 *  返回 null = 合规；返回字符串 = 违规原因。 */
function offenseOf(decl: string): string | null {
  const isTransition = decl.startsWith('transition');
  const body = decl.replace(/^(animation|transition)\s*:\s*/, '');
  const tokens = splitTopLevel(body);
  const firstTiming = tokens.find((t) => MOTION_TOKEN.test(t) || TIME_LITERAL.test(t));
  // 无时长（不该到这，扫描入口已过滤）→ 不算违规
  if (firstTiming === undefined) return null;
  // 时长已 token 化：其后剩余的时间字面量只可能是**延迟**（编排错峰，PRD 允许散写）
  if (MOTION_TOKEN.test(firstTiming)) return null;
  if (isTransition) {
    const idx = tokens.indexOf(firstTiming);
    const props = tokens.slice(0, idx);
    const bad = props.filter((p) => !REGISTERED_TRANSITION_PROPS.has(p));
    return bad.length > 0 ? `字面时长 + 未登记属性 ${bad.join('/')}` : null;
  }
  // animation：第一条时长就是 duration（CSS 简写规定 duration 在 delay 之前）
  const name = tokens[0];
  return REGISTERED_ANIMATIONS.has(name) ? null : `字面时长 + 未登记动画名 ${name}`;
}

/** 取某选择器的规则体（注释已剥；从选择器后的第一个 `{` 到其中最后一个 `;`）。 */
function ruleBody(css: string, selector: string): string {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const i = stripped.indexOf(selector);
  if (i < 0) return '';
  const open = stripped.indexOf('{', i);
  const close = stripped.indexOf('}', open);
  return stripped.slice(open + 1, close);
}

/** 解析一条 `cubic-bezier(a, b, c, d)` 的四个控制点（解析不出 = null）。 */
function bezierPoints(value: string): [number, number, number, number] | null {
  const m = /cubic-bezier\(\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)\s*\)/.exec(value);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
}

/** 按**引擎同款**求值：给定进度 u 解出 p(u)（与 Chromium 的 cubic-bezier 解算同法：
 *  二分求参数 t 使 x(t) = u，再取 y(t)）。 */
function bezierEval(pts: [number, number, number, number], u: number): number {
  const [x1, y1, x2, y2] = pts;
  const cx = (t: number) => 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t ** 2 * x2 + t ** 3;
  const cy = (t: number) => 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t ** 2 * y2 + t ** 3;
  let lo = 0;
  let hi = 1;
  let mid = 0.5;
  for (let i = 0; i < 40; i++) {
    mid = (lo + hi) / 2;
    if (cx(mid) < u) lo = mid;
    else hi = mid;
  }
  return cy(mid);
}

/** 取整套缓动 token 的实测量。
 *
 *  **口径与 2026-11-16 定案那次实测逐字同法**：1000px 的位移、1000ms 的时长、
 *  每 1ms 取一帧（= i 从 0 到 1000，位置 = p(i/1000) × 1000px）。于是
 *  v 的单位是 px/ms、a 是 px/ms²，读数可以直接和台架/真机那次对拍
 *  （旧出相 v0 = 4.345、峰值 a = 0.015；新曲线 v0 = 0.002、峰值 a = 0.006）。 */
function easeProfile(pts: [number, number, number, number]) {
  const N = 1000;
  const DIST = 1000;
  const ys: number[] = [];
  for (let i = 0; i <= N; i++) ys.push(bezierEval(pts, i / N) * DIST);
  const v: number[] = [];
  for (let i = 1; i < ys.length; i++) v.push(ys[i] - ys[i - 1]);
  const a: number[] = [];
  for (let i = 1; i < v.length; i++) a.push(v[i] - v[i - 1]);
  const peakA = Math.max(...a.map(Math.abs));
  let t80 = N;
  for (let i = 0; i < ys.length; i++) {
    if (ys[i] >= DIST * 0.8) {
      t80 = i;
      break;
    }
  }
  return { v0: v[0], v1: v[v.length - 1], peakA, t80 };
}

describe('§15 动效契约（散写时长守卫）', () => {
  it('三档 + 两曲线 + 态变轴在 tokens.css 在册，且档间单调', () => {
    for (const t of ['snap', 'm-ink', 'm-sheet', 'm-scene', 'm-ease-out', 'm-ease-io']) {
      expect(TOKENS_CSS, `缺 --${t}`).toContain(`--${t}:`);
    }
    // 写反了就是「小事慢、大事快」的观感错
    expect(tokenSeconds('m-ink')).toBeLessThan(tokenSeconds('m-sheet'));
    expect(tokenSeconds('m-sheet')).toBeLessThan(tokenSeconds('m-scene'));
  });

  /** 2026-11-16 曲线重标（用户判「粗糙」触发）。
   *
   *  病史：旧出相 `cubic-bezier(0.23, 1, 0.32, 1)` 的**起点速度是均速的 4.345 倍**
   *  （Chromium 逐 1ms 采样实测），即「被弹出后急刹」——全产品粗糙感的物理来源，
   *  与花哨与否无关。且它名字叫「出相」（快起慢收），而 `--m-ease-out` 那条判据
   *  「出相曲线在入场开头会钝住」描述的从来不是这条曲线。
   *
   *  本测把「丝滑」钉成可判的性质，而不是靠手感：
   *    ① 两端速度趋零（v(0)、v(1) ≈ 0）——起点有速度就是「弹」，终点有速度就是「撞」；
   *    ② 两端加速度趋零——落定那一帧不许还在抽；
   *    ③ 峰值加速度有上限——全程不许有一段猛冲；
   *    ④ 不许「前 30% 跑完大半」——那会让剩下的时间是空等。
   *  `--snap` 豁免：它是态变轴（输入回执），要的就是「啪」的即时感，本就不是动效。 */
  it('缓动曲线两端 C2 连续（v(0)=v(1)=0、两端 |a|≈0、峰值加速度有界）', () => {
    const EASE_TOKENS = ['m-ease-out', 'm-ease-io'] as const;
    for (const name of EASE_TOKENS) {
      const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(TOKENS_CSS);
      expect(m, `tokens.css 缺 --${name}`).not.toBeNull();
      const pts = bezierPoints((m as RegExpExecArray)[1]);
      expect(
        pts,
        `--${name} 必须是 cubic-bezier(...)（linear() 多段逼近的折点会产生加速度尖峰，实测差 24 倍）`,
      ).not.toBeNull();

      const p = easeProfile(pts as [number, number, number, number]);
      // ① 两端速度趋零（px/ms，口径见 easeProfile）。旧出相 v0 = 4.345；
      //    新曲线 0.002 —— 判据留 0.05 的余量给浮点误差。
      expect(Math.abs(p.v0), `--${name} 起点有速度（${p.v0.toFixed(3)} px/ms）= 读作「弹出来」`).toBeLessThan(0.05);
      expect(Math.abs(p.v1), `--${name} 终点有速度（${p.v1.toFixed(3)} px/ms）= 读作「撞上去」`).toBeLessThan(0.05);
      // ② 两端加速度趋零。cubic-bezier 的 y 控制点在 0/1 上即两端 |a|→0。
      const y1 = (pts as [number, number, number, number])[1];
      const y2 = (pts as [number, number, number, number])[3];
      expect(y1, `--${name} 的 y1 必须为 0（否则起点带加速度）`).toBe(0);
      expect(y2, `--${name} 的 y2 必须为 1（否则终点带加速度）`).toBe(1);
      // ③ 峰值加速度有上限。现行 0.006；旧出相 0.015 —— 上限取 0.008。
      expect(p.peakA, `--${name} 峰值加速度 ${p.peakA.toFixed(4)} 超界（全程有一段猛冲）`).toBeLessThan(0.008);
      // ④ 不许「前半段跑完大半」。现行 t80 = 696/1000；旧出相 267/1000。
      expect(p.t80, `--${name} 走完 80% 只用 ${p.t80}/1000（头重脚轻，后半程是空等）`).toBeGreaterThan(600);
    }
  });

  it('环境/信号档 token 在册且节奏分层（环境 > 紧张 > 一次性信号）', () => {
    // 这一档不属三档（各有自有节拍），但**必须成 token**——字面时长散写是
    // §15 立法时抓到的同一类病（浮层递出曾写成 0.14/0.15/0.16/0.18/0.24 五值）。
    for (const t of ['m-ambient', 'm-ambient-fast', 'm-signal', 'm-spin']) {
      expect(TOKENS_CSS, `缺 --${t}`).toContain(`--${t}:`);
    }
    expect(TOKENS_CSS, '缺 --m-ease-ambient').toContain('--m-ease-ambient:');
    // 节奏必须分层：环境层最慢（读「还活着」），紧张层比它快，一次性信号更快。
    // 反了就是「环境比告警还急」，读作心跳过速。
    expect(tokenSeconds('m-ambient')).toBeGreaterThan(tokenSeconds('m-ambient-fast'));
    expect(tokenSeconds('m-ambient-fast')).toBeGreaterThanOrEqual(tokenSeconds('m-signal'));
    // 环境层不得快于 1.2s（低于这个值，呼吸开始读作心跳过速——2026-11-17 判据）。
    expect(tokenSeconds('m-ambient')).toBeGreaterThanOrEqual(1.2);
  });

  it('环境/信号动画一律走 token（全仓零字面时长的呼吸/旋转/脉冲）', () => {
    // 反向守卫：这六个动画名此前散写 1.6s/1.4s/0.8s/0.7s/1.5s 字面值，
    // 现要求全部经 var(--m-ambient*) / var(--m-spin) / var(--m-signal)。
    const AMBIENT_ANIMS = [
      'pp-breathe',
      'pp-ink-live',
      'ss-breathe',
      'sr-breathe',
      'pp-pulse',
      'pp-spin',
      'ms-spin',
      'sp-upd-slide',
      'pp-trace-pulse',
    ];
    const offenders: string[] = [];
    for (const file of allCssFiles(SRC)) {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const raw of css.split(';')) {
        const decl = raw
          .slice(raw.lastIndexOf('{') + 1)
          .replace(/\s+/g, ' ')
          .trim();
        const m = /^animation\s*:\s*(.*)$/.exec(decl);
        if (!m) continue;
        for (const part of m[1].split(',')) {
          const norm = part.replace(/\s+/g, ' ').trim();
          const name = AMBIENT_ANIMS.find((n) => new RegExp(`\\b${n}\\b`).test(norm));
          if (!name) continue;
          // 时长必须 token 化（字面值如 `1.6s` 视为散写）
          if (!/var\(--m-(ambient|ambient-fast|signal|spin)\)/.test(norm)) {
            offenders.push(`${file.replace(SRC, 'src')} → ${norm}`);
          }
        }
      }
    }
    expect(
      offenders,
      `环境/信号动画时长散写（改走 --m-ambient* / --m-signal / --m-spin）：\n${offenders.join('\n')}`,
    ).toEqual([]);
    // 反向自证：真扫到了这套动画（防正则漂移把上面扫成空集而恒真）
    expect(TOKENS_CSS).toContain('--m-ambient:');
  });
  it('缓动扫描器自证非永真（喂旧曲线必须红、喂当前曲线必须绿）', () => {
    const old = easeProfile([0.23, 1, 0.32, 1]);
    expect(Math.abs(old.v0)).toBeGreaterThan(0.05); // 旧出相：起点有速度（4.345 px/ms）
    expect(old.t80).toBeLessThan(600); // 旧出相：头重脚轻（267/1000）
    const now = easeProfile([0.4, 0, 0.6, 1]);
    expect(Math.abs(now.v0)).toBeLessThan(0.05); // 新曲线：两端归零（0.002）
    expect(now.t80).toBeGreaterThan(600); // 新曲线：全窗均匀（696/1000）
  });

  it('退役 token 不得复活：--glide / --pp-grow-dur / --pp-grow-ease 全仓零引用', () => {
    const offenders: string[] = [];
    for (const file of allCssFiles(SRC)) {
      // 剥注释：病灶史注释里点名退役 token 是留痕，不是使用
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const dead of ['--glide', '--pp-grow-dur', '--pp-grow-ease']) {
        if (css.includes(dead)) offenders.push(`${file.replace(SRC, 'src')} → ${dead}`);
      }
    }
    expect(offenders, `退役 token 复活（改名即删，不留双轨）：\n${offenders.join('\n')}`).toEqual([]);
    // 反向自证：真读过一套 token（防路径漂移把上面扫成空集而恒真）
    expect(TOKENS_CSS.length).toBeGreaterThan(1000);
  });

  it('禁 `transition: all`（会把将来每个新增属性都拖进过渡）', () => {
    // 2026-10-15 批 2：全仓原有 19 处（全是按钮/芯片的 hover·active 态变），逐站点按
    // **状态变体实际会变的属性并集**改成具名表——零行为变化。留着 all 的害处：
    // 日后给同一元素加 width/padding/left 等布局属性，它们会**静默**获得过渡
    // （看着像卡顿，查起来像玄学）。
    const offenders: string[] = [];
    for (const file of allCssFiles(SRC)) {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      if (/transition:\s*all\b/.test(css)) offenders.push(file.replace(SRC, 'src'));
    }
    expect(offenders, `transition: all（改为具名属性表）：\n${offenders.join('\n')}`).toEqual([]);
  });

  it('散写贝塞尔不得回潮：曲线只有 tokens.css 里那两条', () => {
    const offenders: string[] = [];
    for (const file of allCssFiles(SRC)) {
      if (file.endsWith(join('app', 'tokens.css'))) continue;
      // 剥注释：病灶史注释里写曲线字面量是留痕，不是使用
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      if (/cubic-bezier\(/.test(css)) offenders.push(file.replace(SRC, 'src'));
    }
    expect(offenders, `散写贝塞尔（改用 var(--m-ease-out) / var(--m-ease-io)）：\n${offenders.join('\n')}`).toEqual([]);
  });

  it('纸律：让位过渡**常驻**（不挂 .pp-stream-live 门）且只动 transform', () => {
    // 旧案 `.pp-canvas.pp-stream-live .pp-block` 的门必须已摘——否则用户自己
    // 展开/收起时的重排又是瞬移（本轮的主犯）
    expect(PANEL_CSS.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\.pp-canvas\.pp-stream-live\s+\.pp-block\s*\{/);
    const m = /(?:^|\n)\s*transition:\s*([^;]+);/.exec(ruleBody(PANEL_CSS, '.pp-block {'));
    expect(m, '`.pp-block` 基座缺 transition（让位过渡常驻位）').not.toBeNull();
    const value = (m as RegExpExecArray)[1];
    expect(value).toContain('transform');
    expect(value).toContain('var(--m-sheet)');
    // 铁律：绝不挂 left/top/height（流式高频必卡）
    expect(value).not.toMatch(/\b(left|top|height|width)\b/);
  });

  it('首帧入场必须走 `@starting-style`（挂载即终态的元素上，transition 声明永不生效）', () => {
    // 病灶（2026-10-15 批 3 实测）：设置面板 panel-def 标 `unmountOnClose`（关即卸载），
    // 而 TSX 首帧就带 `.sp-open` ⇒ `opacity: 0 → 1` 的过渡**一次都没跑过**（挂载即终态，
    // 没有前一个计算值可比）——全应用最大的模态是「啪」地出现的。属「声明存在但不生效」
    // 那一类（同 49 处 border 简写被拼装）。
    // 判据：起手式在 `@starting-style` 里；承载它的 `.sp-open` 死抽象不得复活。
    // （剥注释再查——病灶史注释里点名 `.sp-open` 是留痕，不是使用。）
    const settingsCssCode = SETTINGS_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
    const settingsTsxCode = SETTINGS_TSX.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(settingsCssCode).toContain('@starting-style');
    expect(settingsCssCode).not.toContain('.sp-open');
    expect(settingsTsxCode).not.toContain('sp-open');
    // 面板本体：终态 + 开合档的两项过渡（opacity / transform）+ 起手式里的托起位移
    expect(settingsCssCode).toMatch(/@starting-style\s*\{[\s\S]*#settings-panel\s*\{[\s\S]*opacity:\s*0;/);
    expect(settingsCssCode).toContain('transform: translate(-50%, calc(-50% + 8px))');
    // 幕布与面板同档（一次动作至多一个动效主体）
    const overlay = /#settings-panel-overlay\s*\{([^}]*)\}/.exec(settingsCssCode);
    expect(overlay, '缺 #settings-panel-overlay 规则').not.toBeNull();
    expect((overlay as RegExpExecArray)[1]).toContain('transition: opacity var(--m-sheet)');
  });

  it('退场对称：animateExit 的面真收到退场窗，且窗长 = `--m-sheet`', () => {
    // 壳层常量 ↔ CSS token 镜像：CSS 侧播 260ms 的出场，壳层侧就要等 260ms 才卸载
    // （等短了 = 动画播到一半被卸载掐断；等长了 = 面消失了还占着一个空窗）。
    const ms = /const PANEL_LEAVE_MS = (\d+);/.exec(DOCK_TSX);
    expect(ms, 'DockPanel.tsx 缺 PANEL_LEAVE_MS').not.toBeNull();
    expect(Number((ms as RegExpExecArray)[1])).toBe(Math.round(tokenSeconds('m-sheet') * 1000));

    // 相位机 + 标记层（`display: contents` = 不生成盒子 ⇒ 对既有布局零影响）
    expect(DOCK_TSX).toContain('data-panel-leaving');
    expect(DOCK_TSX).toContain("display: 'contents'");
    expect(DOCK_TSX).toContain("useState<'open' | 'leaving' | 'closed'>");
    expect(DOCK_TSX).toContain("canLeave ? 'leaving' : 'closed'");
    // **相位收敛必须在渲染期**（2026-10-16）：`mounted` 判据在渲染期读相位，挪回
    // useEffect ⇒ 收面那一趟相位还是 'open' ⇒ 面被拆掉、effect 再把它当新元素挂回来
    // （入场动画在退场窗里重播 + 窗满一帧到位 = 真机报的「侧栏收藏时跳变」）。
    // 行为面判据 = tests/dock-panel-leave.test.tsx（DOM 节点身份 + 真挂载计数）。
    expect(DOCK_TSX).toContain("if (open && phase !== 'open') setPhase('open');");

    // 三个面：声明（壳层供钩）+ 各自的出场规则（产物消费）——两边都必须在
    expect(SETTINGS_INDEX_TS).toContain('animateExit: true');
    expect([...CANVAS_NAV_INDEX_TS.matchAll(/animateExit: true/g)].length, '书脊 + 侧栏各一条').toBe(2);
    const surfaces: [string, string][] = [
      ['settings-panel', SETTINGS_CSS],
      ['spine-rack', SPINE_CSS],
      ['session-sidebar', SIDEBAR_CSS],
    ];
    for (const [name, css] of surfaces) {
      const code = stripCssComments(css);
      expect(code, `${name} 缺 [data-panel-leaving] 出场规则`).toContain('[data-panel-leaving]');
      // 退场期一律不接点击（否则连点会打在正在消失的面上）
      expect(
        /\[data-panel-leaving\][^{]*\{[^}]*pointer-events:\s*none/.test(code),
        `${name} 的退场规则必须含 pointer-events: none`,
      ).toBe(true);
      // 出场必须真的把面藏起来
      expect(
        /\[data-panel-leaving\][^{]*\{[^}]*opacity:\s*0/.test(code),
        `${name} 的出场规则必须把面淡出（opacity: 0）`,
      ).toBe(true);
    }
    // 侧栏/书脊的入场走**起手式 + 过渡**（2026-10-16 归位，原为 keyframes 入场）：
    // keyframes 与出场过渡抢同一属性时**动画压过渡** ⇒ 「入场播到一半就收」的请求
    // 起不来过渡，面继续滑到 0/1，动画一结束又一帧弹到退场目标（台架实测
    // Δx=−20px/帧）。过渡可被抢占（按当下值掉头），且入场/出场两向档不同
    // （ink / sheet）——transition 取的是**变更后样式**那张表，故逐向写。
    for (const [name, css, sel] of [
      ['spine-rack', SPINE_CSS, '.sr-rack {'],
      ['session-sidebar', SIDEBAR_CSS, '.ss-sidebar {'],
    ] as const) {
      const code = stripCssComments(css);
      const base = ruleBody(css, sel);
      expect(base, `${name} 基座缺入场档过渡（回场那一向靠它）`).toContain('transform var(--m-ink)');
      expect(base, `${name} 基座缺淡入过渡`).toContain('opacity var(--m-ink)');
      expect(base, `${name} 基座不得再挂 keyframes 入场动画（同一属性上动画压过渡，收的请求起不来）`).not.toContain(
        'animation:',
      );
      expect(code, `${name} 缺 @starting-style 首帧起手式`).toMatch(/@starting-style\s*\{[\s\S]*?opacity:\s*0/);
      // 出场档 + 目标值写在退场规则里（窗长 = --m-sheet ↔ PANEL_LEAVE_MS）
      const leaving = /\[data-panel-leaving\][\s\S]*?\}/.exec(code);
      expect(leaving, `${name} 缺退场规则`).not.toBeNull();
      expect((leaving as RegExpExecArray)[0], `${name} 退场规则缺出场档 --m-sheet`).toContain('var(--m-sheet)');
      expect((leaving as RegExpExecArray)[0], `${name} 退场规则必须把面藏起来`).toContain('opacity: 0');
    }
  });

  it('设置页签换景：显隐权收在 `.is-on` 类（含 allow-discrete 出场）+ 切页复位滚动', () => {
    const css = stripCssComments(SETTINGS_CSS);
    // 切换权在产物 CSS：`.is-on` 切 display，`allow-discrete` 让 display 的**出场**
    // 也真的播（浏览器把元素留到过渡结束才隐藏——这是该关键字对 display 的特例语义）
    expect(css).toContain('.sp-tab-content.is-on');
    expect(css).toContain('allow-discrete');
    expect(css).toMatch(/\.sp-tab-content\s*\{[^}]*display:\s*none/);
    // 入场起手走 @starting-style（同设置面板本体那条判据）
    expect(css).toMatch(/@starting-style\s*\{[\s\S]*\.sp-tab-content\.is-on\s*\{[\s\S]*opacity:\s*0/);

    // 跨层归位：provider 页版式（原壳层规则）必须与切换权同层，否则同选择器同特异度
    // 下会被产物 CSS 按源序顶掉（provider 页错落成 block）
    expect(stripCssComments(PROVIDER_CSS_SHELL)).not.toContain('.sp-tab-content');
    expect(css).toContain('.sp-tab-content[data-tab="provider"].is-on');

    // TSX：不再有内联 display 互斥；改为类；切页复位滚动容器
    expect(SETTINGS_TSX).not.toContain('display: activeTab');
    expect([...SETTINGS_TSX.matchAll(/\$\{activeTab === '\w+' \? ' is-on' : ''\}/g)].length, '八个页').toBe(8);
    expect(SETTINGS_TSX).toContain('contentRef');
    expect(SETTINGS_TSX).toMatch(/el\.scrollTop = 0/);
  });

  it('读数微动效：只有**离散步进**抬计数（滚轮连续缩放不抬，否则重播成抖动）', () => {
    // store 供计数 + 唯一抬升口
    expect(CANVAS_VIEW_STORE_TS).toContain('zoomTick');
    expect(CANVAS_VIEW_STORE_TS).toContain('markZoomStep');
    expect(CANVAS_VIEW_STORE_TS).toMatch(
      /markZoomStep:\s*\(\)\s*=>\s*set\(\(s\)\s*=>\s*\(\{\s*zoomTick:\s*s\.zoomTick \+ 1/,
    );

    // 只有 stepZoom / resetZoom 两处抬（滚轮路径 setView 直接写，不经计数）
    expect([...VIEWPORT_TS.matchAll(/markZoomStep\(\)/g)].length, 'stepZoom + resetZoom 各一处').toBe(2);
    // 端点守卫：档位夹持返回同值时不抬（否则读数空跳一下）
    expect(VIEWPORT_TS).toContain('if (target === v.zoom) return;');
    expect(VIEWPORT_TS).toMatch(/Math\.abs\(v\.zoom - 1\) < 1e-9\) return;/);

    // 消费面：key 挂在内层 span（重挂按钮会丢焦点），且动画只挂在 span 上
    expect(PANEL_TSX).toContain('<span key={zoomTick} className="pp-zoom-num">');
    expect(PANEL_TSX).toMatch(/const zoomTick = useCanvasViewStore\(\(s\) => s\.zoomTick\)/);
    const css = stripCssComments(PANEL_CSS);
    expect(css).toMatch(/\.pp-zoom-num\s*\{[^}]*animation:\s*pp-readout-tick var\(--m-ink\)/);
    // 量纲钉死：2px + .72 起墨（读数位移一大会读成「字在跳」）
    const kf = /@keyframes pp-readout-tick\s*\{[\s\S]*?\n\}/.exec(css);
    expect(kf, '缺 pp-readout-tick').not.toBeNull();
    expect((kf as RegExpExecArray)[0]).toContain('translate: 0 2px');
    expect((kf as RegExpExecArray)[0]).toContain('opacity: 0.72');
  });

  it('让位过渡不被状态变体静默掐掉（`transition:` 是整表替换，不是合并）', () => {
    // 病灶形态：日后有人给 `.pp-block.pp-pinned { transition: box-shadow … }`——
    // 整表被替换，该状态下的块**丢掉 transform**，让位平滑静默失效（声明看着都在）。
    // 判据：凡以 `.pp-block` 单复合选择器开头的规则，若声明 transition 就必须含 transform。
    const stripped = PANEL_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
    const offenders: string[] = [];
    for (const m of stripped.matchAll(/(?:^|\n)(\.pp-block[\w.-]*)\s*\{([^}]*)\}/g)) {
      const [, selector, body] = m as RegExpMatchArray;
      const t = /(?:^|\n)\s*transition\s*:\s*([^;]+);/.exec(body);
      if (t && !t[1].includes('transform')) offenders.push(`${selector} { transition: ${t[1].trim()} }`);
    }
    expect(
      offenders,
      `这些块的 transition 整表替换会掐掉让位过渡（要么别在变体上声明 transition，要么把 transform 一并写上）：\n${offenders.join('\n')}`,
    ).toEqual([]);
  });

  it('手律：手驱动布局零缓动——豁免在册 + 壳层真发放 pp-live-hand', () => {
    expect(PANEL_CSS).toContain('.pp-canvas.pp-live-hand .pp-block');
    expect(PANEL_CSS).toContain('.pp-canvas .pp-block.pp-dragging');
    // 类必须真由壳层按手势发放（只在 CSS 写选择器 = 永不命中的死规则）
    expect(PANEL_TSX).toMatch(/edgeDragPos \|\| regionCornerPos \? ' pp-live-hand' : ''/);
  });

  it('约束律：相机飞行自觉读 matchMedia（CSS 的 reduced-motion 豁免管不到 rAF）', () => {
    expect(FOCUS_TS).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
    // 两处飞行（flyToPoint / glideViewTo）都必须走同一守卫
    const guards = [...FOCUS_TS.matchAll(/if \(prefersReducedMotion\(\)\) \{/g)].length;
    expect(guards, '两处 rAF 飞行都要有 reduced-motion 短路').toBe(2);
    // 时长不再在本文件散写两遍魔数
    expect(FOCUS_TS).not.toMatch(/DURATION = \d+/);
  });

  it('化卷那一拍（V2-P3 · 2026-11-16 改判「纸不动，字换页」）：窗长镜像 --m-sheet + 纸身只让位不动', () => {
    const morph = /export const DRAFT_MORPH_MS = (\d+);/.exec(DRAFT_STORE_TS);
    expect(morph, 'draft-sheet-store.ts 缺 DRAFT_MORPH_MS').not.toBeNull();
    expect(Number((morph as RegExpExecArray)[1])).toBe(Math.round(tokenSeconds('m-sheet') * 1000));

    const sheetCss = stripCssComments(DRAFT_CSS);
    // 化卷期：纸身**当帧让位**（背景与影撤掉，由底下那张同纹同盒的纸接手），
    // 自身不播任何动画——走的是纸上的字（下面两条）。
    const rule = /\.pp-draft-sheet\.pp-draft-morph\s*\{([\s\S]*?)\n\}/.exec(sheetCss);
    expect(rule, '缺化卷规则（.pp-draft-sheet.pp-draft-morph）').not.toBeNull();
    // ① 纸身让位：背景/影撤掉（底下那张同纹同盒的纸接手）——这是「纸没动」的实现本身。
    const body = (rule as RegExpExecArray)[1];
    expect(body, '纸身没有让位（背景仍画着，会盖住底下的墨）').toContain('background-image: none');
    expect(body, '纸身没有让位（影还在）').toContain('box-shadow: none');
    // ② 纸身**不播动画**：任何 animation 声明都是「纸在动」——本拍的主语是字，不是纸。
    expect(body, '纸身不许自己播动画（这一拍动的是字）').not.toMatch(/\banimation\s*:/);
    // ③ 纸律：整叶不得声明 transform/translate/width/scale（纸纹与 InkLayer 对位红线）。
    expect(body).not.toMatch(/\b(transform|translate|width|scale)\b/);

    // ④ 纸上的字**两条退法**，各有去处（见 draft-sheet.css 头注）：
    //    天头四行升到卷首将落的位置（位移量走 --draft-rise，由组件按卷高−纸高算）；
    //    天头之下那条输入面只上移 8px（§15 距离律：≤8px 用显形档）。
    const folioOut = /\.pp-draft-sheet\.pp-draft-morph \.pp-folio-inner \{([\s\S]*?)\n\}/.exec(sheetCss);
    expect(folioOut, '缺天头退场规则').not.toBeNull();
    expect((folioOut as RegExpExecArray)[1]).toContain('pp-draft-folio-out var(--m-ink) forwards;');
    const folioFrames = /@keyframes pp-draft-folio-out\s*\{([\s\S]*?)\n\}/.exec(sheetCss);
    expect(folioFrames, '缺天头退场 keyframes').not.toBeNull();
    expect((folioFrames as RegExpExecArray)[1]).toContain('var(--draft-rise');

    const stackOut = /\.pp-draft-sheet\.pp-draft-morph \.pp-draft-stack \{([\s\S]*?)\n\}/.exec(sheetCss);
    expect(stackOut, '缺输入面退场规则').not.toBeNull();
    expect((stackOut as RegExpExecArray)[1]).toContain('pp-draft-morph var(--m-ink) forwards;');
    const frames = /@keyframes pp-draft-morph\s*\{([\s\S]*?)\n\}/.exec(sheetCss);
    expect(frames, '缺输入面退场 keyframes').not.toBeNull();
    expect((frames as RegExpExecArray)[1]).toContain('translate: 0 -8px');
    expect((frames as RegExpExecArray)[1]).toContain('opacity: 0');
    // 两条都走独立 translate（不写 transform——块定位用内联 transform，见 base.css 事故注）
    expect((frames as RegExpExecArray)[1]).not.toMatch(/\btransform\b/);

    // ⑤ 反向自证：纸体基座也不许声明 transform/translate（纸律，同卷开合那条）
    const base = /^\.pp-draft-sheet \{([\s\S]*?)\n\}/m.exec(sheetCss);
    expect(base, '缺纸体基座规则').not.toBeNull();
    expect((base as RegExpExecArray)[1]).not.toMatch(/\b(transform|translate)\b/);

    // ⑥ 落纸入场（pp-draft-in）只给**在办的纸**，不给交接态：多纸拆分之后 PaperView → MorphView
    //    是另一棵树，新挂载的 .pp-draft-sheet 会从 opacity 0 重播 pp-draft-in——发送那一帧
    //    纸整张透明，随后淡回来盖住已经落好的卷（“纸不动，字换页”整窗作废）。
    //    入场动画因此收进 :not(.pp-draft-morph)；基座本身不许再带 animation。
    expect((base as RegExpExecArray)[1], '纸体基座自带 animation 会在交接态的新挂载上重播').not.toMatch(
      /\banimation\s*:/,
    );
    const birth = /\.pp-draft-sheet:not\(\.pp-draft-morph\)\s*\{([\s\S]*?)\n\}/.exec(sheetCss);
    expect(birth, '缺「只给在办的纸」的落纸入场规则').not.toBeNull();
    expect((birth as RegExpExecArray)[1]).toContain('pp-draft-in var(--m-sheet) backwards;');
  });

  it('非法简写不得回潮：`var(--m-*) var(--m-ease-*)` = 整条 animation/transition 被丢弃', () => {
    // 2026-11-15 实测：`--m-sheet: 0.26s cubic-bezier(...)` 自带一条曲线，简写里再叠第二段
    // = 解析失败 ⇒ **声明级联丢弃**（不是取前者也不是取后者）。当时全仓 10 处、8 条动效
    // 静默失效：卷开合/落纸/落墨/化卷淡出全躺着，界面读作「啪一下」。Chrome 里判据是
    // `el.getAnimations()` 为空、`animationName` 为 none——CSS 源码里却写得整整齐齐。
    // 曲线一律 longhand（先例 app/tip/tip.css），本测守全仓。
    const offenders: string[] = [];
    for (const file of allCssFiles(SRC)) {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of css.matchAll(/var\(--m-(?:snap|ink|sheet|scene)\)\s+var\(--m-ease-(?:out|io)\)/g)) {
        offenders.push(`${file.replace(SRC, 'src')} → ${m[0]}`);
      }
    }
    expect(
      offenders,
      '双曲线简写（时长 token 已自带曲线；改用 longhand `animation-timing-function:`）：\n' + offenders.join('\n'),
    ).toEqual([]);
  });

  it('跨语言镜像同值（TS ↔ CSS token）：相机飞行 ↔ --m-sheet、TOAST_FADE_MS ↔ --m-sheet', () => {
    const flight = /const FOCUS_FLIGHT_MS = (\d+);/.exec(FOCUS_TS);
    expect(flight, 'use-paper-focus.ts 缺 FOCUS_FLIGHT_MS').not.toBeNull();
    expect(Number((flight as RegExpExecArray)[1])).toBe(Math.round(tokenSeconds('m-sheet') * 1000));

    const fade = /export const TOAST_FADE_MS = (\d+);/.exec(TOAST_STORE_TS);
    expect(fade, 'toast-store.ts 缺 TOAST_FADE_MS').not.toBeNull();
    expect(Number((fade as RegExpExecArray)[1])).toBe(Math.round(tokenSeconds('m-sheet') * 1000));
  });

  it('全仓 CSS：带字面时长的 animation/transition 只许落在 §15 登记表内', () => {
    const decls = literalTimingDeclarations();
    expect(decls.length, '一个字面时长都没扫到 = 扫描面失灵').toBeGreaterThan(5);

    const offenders = decls
      .map(({ file, decl }) => ({ file, decl, why: offenseOf(decl) }))
      .filter((r) => r.why !== null)
      .map((r) => `${r.file} → ${r.decl}  [${r.why}]`);
    expect(
      offenders,
      '散写时长。结构性动作必须走 --m-ink / --m-sheet / --m-scene；' +
        '若确属仪式/信号/环境/读数件，把它登记进本文件的两张 §15 表并同批写进规格书：\n' +
        offenders.join('\n'),
    ).toEqual([]);
  });

  it('扫描器自证：登记表内的字面时长确实被判合规（防守卫变永真）', () => {
    // 三支取样：仪式（sh-stamp）、环境（pp-ink-live）、读数件（width 过渡）
    expect(offenseOf('animation: sh-stamp 0.6s cubic-bezier(0.23, 1, 0.32, 1) 0.12s both')).toBeNull();
    expect(offenseOf('animation: pp-ink-live 1.6s ease-in-out infinite')).toBeNull();
    expect(offenseOf('transition: width 0.4s cubic-bezier(0.23, 1, 0.32, 1)')).toBeNull();
    // 反向：未登记的字面时长必须被抓（否则本测白跑）
    expect(offenseOf('animation: pp-enter 0.24s cubic-bezier(0.23, 1, 0.32, 1) backwards')).not.toBeNull();
    expect(offenseOf('transition: transform 0.3s ease')).not.toBeNull();
    // 时长走 token 时，尾随的 delay 字面量放行（编排错峰不属时长）
    expect(offenseOf('animation: pp-empty-in var(--m-sheet) 0.08s both')).toBeNull();
    expect(offenseOf('animation: foo 0.5s var(--m-ease-out)')).not.toBeNull();
  });

  it('卷开合两窗（2026-10-18，力度定案「丙 · io ＋ 墨 18px」）：窗长镜像 + 两向走 io + 纸律只动 opacity', () => {
    // 窗长 = --m-sheet（CSS 播 260ms，壳层就留 260ms——留短了动画被卸载掐断）
    const ms = /export const REGION_MOTION_MS = (\d+);/.exec(REGION_MOTION_TS);
    expect(ms, 'region-motion.ts 缺 REGION_MOTION_MS').not.toBeNull();
    expect(Number((ms as RegExpExecArray)[1])).toBe(Math.round(tokenSeconds('m-sheet') * 1000));
    /* 2026-11-17 交互原语收口批 B：退场窗改**事件驱动**（.pp-region[data-leaving] 的
     * transitionend），REGION_MOTION_MS 退成那条事件的保险兜底——CSS 侧那条过渡的
     * 时长仍是 --m-sheet，故上面这条镜像对拍照旧成立。事件路径由
     * tests/motion-end.test.ts 钉语义、region-motion.test.ts 钉卸载时机。 */

    const css = stripCssComments(PANEL_CSS);

    // 入场（落纸）：**窗内类**驱动的一次性淡入——不许用 `@starting-style`（流区随
    // 虚拟化卸载/重挂，挂首帧入场 = 平移时纸面反复「凭空浮现」，§15 已钉）。
    // 曲线必须是 **io**：ease-out 把 80% 的变化压在头 30%（台架实测入场可见变化
    // 1.65 vs 3.99——「力度定案」的实测依据，写在 CSS 注释里）。
    const spread = ruleBody(PANEL_CSS, '.pp-region.pp-spread {');
    expect(spread, '缺落纸入场规则').toContain('pp-spread-in var(--m-sheet) backwards;');
    expect(spread, '落纸的曲线必须 longhand 写（双曲线简写 = 非法，整条被丢弃）').toContain(
      'animation-timing-function: var(--m-ease-io);',
    );
    expect(css, '落纸 keyframes 缺位').toContain('@keyframes pp-spread-in');
    // 摊开 = 摊上画布 + 设活卷：两条动画同时在位（animation 是整表替换不是合并）
    expect(css, '摊开+活卷时两条动画必须都写').toMatch(
      /\.pp-region\.pp-spread\.pp-region-active\s*\{[^}]*pp-region-take[^}]*pp-spread-in var\(--m-sheet\) backwards/,
    );
    // 纸律：整叶只动 opacity——落纸规则的 keyframes 只碰 opacity，且规则本体不得
    // 声明 transform/translate/left/top/height（纸纹 background-position 与 InkLayer 对位红线）
    const spreadIn = /@keyframes pp-spread-in\s*\{([\s\S]*?)\n\}/.exec(css);
    expect(spreadIn, '落纸 keyframes 缺位或形状变了').not.toBeNull();
    expect((spreadIn as RegExpExecArray)[1]).toContain('opacity: 0');
    expect(spread).not.toMatch(/\b(transform|translate|left|top|height)\b/);

    // 落纸的**墨**：卷首 + 块自 18px 落下，同档同曲线（8px 在实机读不出来——台架实测
    // 落幅 8→28px 只再 +10%，故取 18px 这一档）；走独立 translate，绝不写 transform
    const drop = /@keyframes pp-drop-in\s*\{([\s\S]*?)\n\}/.exec(css);
    expect(drop, '缺落纸的墨 keyframes（pp-drop-in）').not.toBeNull();
    expect((drop as RegExpExecArray)[1]).toContain('translate: 0 18px');
    expect(css).toMatch(/\.pp-block\.pp-drop\s*\{[^}]*pp-drop-in var\(--m-sheet\) backwards/);
    expect(css, '卷首要与块同落').toMatch(/\.pp-region\.pp-spread \.pp-folio-head\s*\{[^}]*pp-drop-in/);
    /* **出生即交接**（2026-11-15 化卷批 → 2026-11-16 改判）：纸化成的卷不重播纸淡入。
     * 旧口径是「墨让一拍：纸 0–160ms 撤字，墨 100ms 才落」——真机定帧实测那 100ms 里
     * 屏上几乎没字（纸的字退完了、卷的字还没起），读作「空了一下」。
     * 现在纸的天头是**升到卷首将落的位置**再退（同为 --m-ink），两页字在同一处交接，
     * 故墨可以早落：卷首 0.04s、正文 0.08s（编排错峰，§15 允许字面 delay）。
     * 判据 = 两片都仍有 `pp-rise` 档（只落墨、不让纸淡第二次），且错峰在 0.1s 之内。 */
    for (const [name, source, delay] of [
      ['paper-base.css', css, '0.08s'],
      ['paper-folio.css', stripCssComments(FOLIO_CSS), '0.04s'],
    ] as const) {
      const re = new RegExp(`\\.pp-region\\.pp-rise[^{]*\\{[^}]*pp-drop-in var\\(--m-ink\\) ${delay} backwards`);
      expect(source, `${name} 缺出生即交接的落墨规则（pp-rise）：只落墨、不让纸淡第二次`).toMatch(re);
    }

    // 退场（起纸）：[data-leaving] 淡出 + 不接点击，曲线同为 io；墨随纸沉走**独立 translate**
    // （块定位用内联 transform——任何一帧声明 transform 会把块钉到左上角，2026-09-03 事故）
    const regionLeave = /\.pp-region\[data-leaving\]\s*\{([^}]*)\}/.exec(css);
    expect(regionLeave, '缺流区退场规则').not.toBeNull();
    expect((regionLeave as RegExpExecArray)[1]).toContain('opacity: 0');
    expect((regionLeave as RegExpExecArray)[1]).toContain('pointer-events: none');
    expect((regionLeave as RegExpExecArray)[1]).toContain('var(--m-ease-io)');
    const blockLeave = /\.pp-block\.pp-leaving\s*\{([^}]*)\}/.exec(css);
    expect(blockLeave, '缺离场块的起纸规则').not.toBeNull();
    const body = (blockLeave as RegExpExecArray)[1];
    expect(body).toContain('translate: 0 18px'); // 与入场同幅（退场逆写）
    expect(body, '离场块的 transition 必须带上 transform（让位常驻位）').toContain('transform var(--m-sheet)');
    expect(body).toContain('var(--m-ease-io)');
    expect(body).not.toMatch(/(^|[^e])transform\s*:/); // 不得写 transform（只能写 transition 里的那项）
    expect(css, '卷首退场与块同沉').toMatch(/\.pp-region\[data-leaving\] \.pp-folio-head\s*\{[^}]*translate: 0 18px/);

    // 壳层真读了这两窗（不只是 CSS 写了规则）：落纸窗 + 离场窗 + 块的落纸类
    expect(PANEL_TSX).toContain('stepRegionMotion');
    expect(PANEL_TSX).toContain('data-leaving');
    expect(PANEL_TSX).toContain("' pp-drop'");
  });

  it('沉降窗（余波，2026-11-17 判据板批）：窗长镜像 --m-ambient + 伪元素两段影 + 不碰纸', () => {
    /* 用户判据（四问十二案，乙·乙·乙·丙）：纸要「有来路」「落定之后还要有余」。
     * 纸律禁止 .pp-region 声明 transform/translate（纸纹与 InkLayer 对位红线），
     * 故「被推上来」只能由**影子**讲：伪元素在 lift 档淡出，前 16% 落到「刚落定」、
     * 其后散尽。窗长是环境档（余波是「动作之后的一段时间」，不属三档动作）。 */
    const ms = /export const REGION_SETTLE_MS = (\d+);/.exec(REGION_MOTION_TS);
    expect(ms, 'region-motion.ts 缺 REGION_SETTLE_MS').not.toBeNull();
    expect(Number((ms as RegExpExecArray)[1])).toBe(Math.round(tokenSeconds('m-ambient') * 1000));

    const settle = ruleBody(PANEL_CSS, '.pp-region.pp-settling::after {');
    expect(settle, '余波动画缺位').toContain('var(--m-ambient)');
    expect(settle, '曲线必须 longhand 写（双曲线简写 = 整条非法）').toContain(
      'animation-timing-function: var(--m-ease-io);',
    );

    const keyframes = /@keyframes pp-sheet-settle\s*\{([\s\S]*?)\n\}/.exec(stripCssComments(PANEL_CSS));
    expect(keyframes, '余波 keyframes 缺位').not.toBeNull();
    const body = (keyframes as RegExpExecArray)[1];
    expect(body, '余波必须两段：落定（16%）+ 散尽').toContain('16%');
    expect(body).toContain('opacity: 0.95');
    expect(body).toContain('opacity: 0');

    // 纸律：伪元素基座只放影，宿主本体不因余波多出任何几何声明
    const base = ruleBody(PANEL_CSS, '.pp-region::after {');
    expect(base, '缺余波伪元素基座').toContain('pointer-events: none');
    expect(base).not.toContain('transform');
    expect(base).not.toContain('translate');

    // 壳层真读了这个窗（不只是 CSS 写了类）
    expect(PANEL_TSX).toContain('pp-settling');
  });
});
