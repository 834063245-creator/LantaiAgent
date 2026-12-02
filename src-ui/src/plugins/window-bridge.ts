// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT.

// postMessage 白名单桥 — 宿主侧（app shell 四件套 · 件 A，S3）。
//
// 隔离模型（§4-3 拍板 iframe 真隔离）：窗内容是插件自包含 HTML（资产通道
// 寻址，opaque origin——sandbox 不给 allow-same-origin），拿不到宿主桥
// window.__lantai_plugin_host__。窗内向宿主要能力走本桥：
//   - 窗 → 宿主：`{ protocol, op: 'call', reqId, method, params }`
//     → 宿主回 `{ protocol, op: 'result', reqId, ok, result | error }`；
//   - 宿主 → 窗：仅加载完成/卸载告警两种广播
//     （`{ protocol, op: 'event', event: 'bridge-ready' | 'window-closing' }`）。
//
// 白名单纪律（§4-3：方法级白名单，不整体开放 mods）：默认最小集 =
// fs 数据目录四动作（list/read/write/delete）+ notify。其余按需申请，
// 清单以此处 switch 为准。
//
// 信任模型：**插件身份由容器侧绑定**（绑定表 contentWindow → pluginName，
// 视口容器在 iframe onLoad 时登记）——窗内消息不携带也不可信插件名；
// event.source 不在绑定表 = 静默丢弃。fs 路径围栏在 Rust plugin_data
// （名字 + rel 双围栏 + canonicalize 前缀），本桥只做形状校验。

import { useShellStore } from '../app/shell-store';
import {
  kernelListDirectory,
  kernelListDirectoryFlat,
  kernelOpenWithSystem,
  kernelReadFile,
  kernelReadFileBase64,
  kernelSearchContent,
  kernelStatFile,
  kernelWriteFile,
} from '../rpc-contract';
import { summarizeDocumentDiff } from '../state/plugin-document-diff';
import { hasPendingReviewForWindow, requestDocumentReview } from '../state/plugin-document-review';
import {
  grantDocumentLease,
  hasDocumentGrantForPath,
  hasDocumentLease,
  issueDocumentGrant,
  pendingWorkspaceGrant,
  resolveDocumentGrant,
  resolveWorkspaceGrant,
} from '../state/plugin-document-store';
import {
  contentRevision,
  isWithinWorkspace,
  joinWorkspacePath,
  mimeOfPath,
  normalizeRelPath,
  relativeWorkspacePath,
  resolveFileHref,
} from '../state/plugin-workspace-path';
import { useWorkspaceFsStore, type WorkspaceFsMutation } from '../state/workspace-fs-store';
import type { PluginDataFs } from './data-fs';
import { pluginDataFs } from './data-fs';

/** 桥协议标识（窗内 SDK 与宿主对拍——非本协议的 message 静默忽略）。 */
export const WINDOW_BRIDGE_PROTOCOL = 'lantai-plugin-bridge';

/** 宿主→窗广播事件（§4-3：以加载完成/卸载告警为限）。
 *  - bridge-ready：宿主桥已就绪（窗内从此发 call 不会丢）；
 *  - window-closing：即将关窗（尽力而为告警——iframe 移除与投递同拍，
 *    收到与否无保证；需要可靠持久化的插件应改动即存）。
 *  - workspace-open：`{ rootToken, rootPath, sessionFiles? }`（P1；sessionFiles = 本卷引用的
 *    工作区相对路径，可见事实，不是扫盘结果）。
 *  - doc-open：`{ docToken, path, rootToken? }`；doc-saved / doc-rejected 见下。
 *  - tree-changed（v79）：`{ relPath, kind }`——根内某处写/删/改名（Agent 工具、宿主写、
 *    本窗保存都会触发）；`relPath` 是变更后的相对路径（rename 另发一条旧路径）。
 *  - doc-changed（v79）：`{ relPath, kind }`——**本窗持有文档令牌**的那份文件被外部改过；
 *    与 `doc-saved` 的分工：`doc-saved` 只回本窗自己交的那张单，`doc-changed` 是谁改的都报。 */
export type WindowBridgeEvent =
  | 'bridge-ready'
  | 'window-closing'
  | 'workspace-open'
  | 'doc-open'
  /** 改稿单裁决回推（批 2）：approve → 已落盘；reject → 用户退回或写盘失败（带 reason）。 */
  | 'doc-saved'
  | 'doc-rejected'
  | 'tree-changed'
  | 'doc-changed';

/** 桥方法白名单（默认最小集——扩展须过契约审视，克制开面）。 */
export type WindowBridgeMethod =
  | 'fs.list'
  | 'fs.read'
  | 'fs.write'
  | 'fs.delete'
  | 'notify'
  /** 文档通道（批 1 只读）：凭令牌读宿主文档——只收 docToken，不收路径。 */
  | 'doc.read'
  /** 文档通道（批 2 写回）：交新正文 → 宿主出改稿单；回执只报 pending-review。 */
  | 'doc.save'
  /** 工作区授权（P1）：根令牌 + 相对路径；`ws.read` 顺带签发文档令牌。 */
  | 'ws.list'
  | 'ws.read'
  /** 工作区搜索（P1c）：name = 路径名，content = 全文；只回根内相对路径。 */
  | 'ws.search'
  /** 文档内相对链接 / 相对图片（P1c）：按当前文档目录解析，根外拒绝。 */
  | 'doc.follow'
  | 'doc.asset'
  /** 工作区文件元信息（v79）：`{ size, isDir, mtime, rev }`——树/标签判新鲜用，不读正文。 */
  | 'ws.stat'
  /** 工作区资产（v79，非文本面）：图片/PDF 读成 data URL（8 MiB 源上限）。 */
  | 'ws.asset'
  /** 非文本出口（v79）：交系统默认程序打开——图片/PDF/Office/压缩等不再只弹一句提示。 */
  | 'ws.openExternal'
  /** 同上，但凭文档令牌（宿主直接开窗、没有工作区根的那种文档）。 */
  | 'doc.openExternal';

/** 工作区搜索命中（相对根路径；content 模式带行号与预览）。 */
export interface WorkspaceSearchHit {
  relPath: string;
  line?: number;
  preview?: string;
}

export interface WorkspaceSearchResult {
  hits: WorkspaceSearchHit[];
  truncated?: boolean;
}

/** 每窗依赖（fs/notify 可注入——测试隔离 RPC 通道；缺省真源）。 */
export interface WindowBridgeDeps {
  fs: Pick<PluginDataFs, 'list' | 'read' | 'write' | 'delete'>;
  notify: (text: string) => void;
  /** 读宿主文档正文（路径来自宿主签发的令牌解析，窗不参与——见 plugin-document-store）。 */
  readDocument: (path: string) => Promise<string>;
  /** 写回宿主文档（只在改稿单被批准后调用；路径同样来自令牌解析）。 */
  writeDocument: (path: string, content: string) => Promise<void>;
  /** 列一层工作区目录（P1；缺省 = kernelListDirectoryFlat）。 */
  listDirectory?: (path: string) => Promise<Array<{ name: string; is_dir: boolean; size?: number }>>;
  /** 读工作区文件（P1；缺省 = kernelReadFile——与 readDocument 同源）。 */
  readWorkspaceFile?: (path: string) => Promise<string>;
  /** 工作区搜索（P1c；缺省 = 递归列目录 / search_cap）。 */
  searchWorkspace?: (
    rootPath: string,
    query: string,
    mode: 'name' | 'content',
    limit: number,
  ) => Promise<WorkspaceSearchResult>;
  /** 读工作区资产（图片/PDF，base64；缺省 = kernelReadFileBase64）。 */
  readWorkspaceAsset?: (path: string) => Promise<string>;
  /** 文件元信息（v79 `ws.stat`；缺省 = fs_cap stat）。 */
  statFile?: (path: string) => Promise<{ size: number; isDir: boolean; mtime: number }>;
  /** 交系统默认程序打开（v79 非文本出口；缺省 = fs_cap open_with_system）。 */
  openWithSystem?: (path: string) => Promise<string>;
  /** 写前快照落盘（v79 写租约；缺省 = fs_cap write）。落点由宿主算，窗看不到。 */
  writeSnapshot?: (path: string, content: string) => Promise<void>;
}

/** 递归把目录树摊平为相对路径（name 搜索用；忽略项由 kernelListDirectory 过滤）。 */
function flattenWorkspaceFiles(
  entries: Array<{ name: string; is_dir: boolean; children?: Array<{ name: string; is_dir: boolean }> | null }>,
  prefix = '',
  out: string[] = [],
): string[] {
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.is_dir) {
      if (entry.children) flattenWorkspaceFiles(entry.children, rel, out);
      continue;
    }
    out.push(rel);
  }
  return out;
}

/** 缺省工作区搜索：name = 递归列目录后在宿主过滤；content = search_cap 全文。 */
async function defaultSearchWorkspace(
  rootPath: string,
  query: string,
  mode: 'name' | 'content',
  limit: number,
): Promise<WorkspaceSearchResult> {
  const needle = query.trim().toLowerCase();
  const safeLimit = Math.max(1, Math.min(limit, 500));
  if (mode === 'name') {
    const tree = await kernelListDirectory(rootPath, true);
    const files = flattenWorkspaceFiles(tree);
    const hits = files
      .filter((rel) => !needle || rel.toLowerCase().includes(needle))
      .slice(0, safeLimit)
      .map((relPath) => ({ relPath }));
    return { hits, truncated: files.length > safeLimit };
  }
  const raw = await kernelSearchContent({
    directory: rootPath,
    pattern: query,
    maxMatches: safeLimit,
    maxFiles: safeLimit,
    collectLines: true,
    contextLines: 0,
  });
  const hits: WorkspaceSearchHit[] = [];
  for (const file of raw.files ?? []) {
    const relPath = relativeWorkspacePath(rootPath, file.file);
    if (relPath == null) continue;
    for (const match of file.matches ?? []) {
      hits.push({
        relPath,
        line: match.line,
        preview: String(match.content ?? '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160),
      });
      if (hits.length >= safeLimit) break;
    }
    if (hits.length >= safeLimit) break;
  }
  return { hits, truncated: raw.budget_truncated === true || hits.length >= safeLimit };
}

export function defaultWindowBridgeDeps(): WindowBridgeDeps {
  return {
    fs: pluginDataFs,
    notify: (text) => useShellStore.getState().pushStatus(text),
    readDocument: (path) => kernelReadFile(path),
    writeDocument: async (path, content) => {
      await kernelWriteFile(path, content);
    },
    listDirectory: (path) => kernelListDirectoryFlat(path),
    readWorkspaceFile: (path) => kernelReadFile(path),
    searchWorkspace: defaultSearchWorkspace,
    readWorkspaceAsset: (path) => kernelReadFileBase64(path),
    statFile: async (path) => {
      const info = await kernelStatFile(path);
      return { size: info.size, isDir: info.isDir, mtime: info.mtime };
    },
    openWithSystem: (path) => kernelOpenWithSystem(path),
    writeSnapshot: async (path, content) => {
      await kernelWriteFile(path, content);
    },
  };
}

interface BridgeBinding {
  pluginName: string;
  windowId: string;
  deps: WindowBridgeDeps;
  /** 文档通道（manifest.app.documents 折算）：false ⇒ 桥面不认 doc.*（kill switch）。 */
  documents: boolean;
  /** 工作区授权（manifest.app.workspace 折算）：false ⇒ 桥面不认 ws.*（kill switch）。 */
  workspace: boolean;
}

/** 绑定表：contentWindow → 插件身份（容器侧权威——消息不携带插件名）。 */
const bindings = new Map<Window, BridgeBinding>();
let listener: ((ev: MessageEvent) => void) | null = null;

function ensureListener(): void {
  if (listener || typeof window === 'undefined') return;
  listener = (ev: MessageEvent) => {
    void handleHostMessage(ev);
  };
  window.addEventListener('message', listener);
}

function dropListenerIfIdle(): void {
  if (bindings.size > 0 || !listener) return;
  if (typeof window !== 'undefined') window.removeEventListener('message', listener);
  listener = null;
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function reqStr(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new Error(`参数 ${what} 必须是字符串`);
  return value;
}

/** 文档内相对引用 → 根内绝对路径（follow/asset 共用；根外/无根一律拒）。 */
function resolveDocumentHref(
  binding: BridgeBinding,
  docToken: string,
  href: string,
): { target: string; relPath: string; rootToken: string } {
  const grant = resolveDocumentGrant(binding.windowId, binding.pluginName, docToken);
  if (grant == null) throw new Error('文档令牌无效或已过期');
  if (grant.rootToken == null) throw new Error('该文档没有工作区根，无法解析相对引用');
  const root = resolveWorkspaceGrant(binding.windowId, binding.pluginName, grant.rootToken);
  if (root == null) throw new Error('工作区根令牌无效或已过期');
  const target = resolveFileHref(grant.path, href);
  if (target == null) throw new Error('相对引用非法（只收相对路径，禁 scheme/绝对路径/反斜杠）');
  if (!isWithinWorkspace(root.rootPath, target)) throw new Error('相对引用越出工作区根');
  const relPath = relativeWorkspacePath(root.rootPath, target);
  if (relPath == null || relPath === '') throw new Error('相对引用越出工作区根');
  return { target, relPath, rootToken: grant.rootToken };
}

/** `openExternal` 的可执行/脚本后缀拒绝表。
 *
 *  为什么要有这张表：ShellExecuteW 对 `.exe` / `.bat` / 脚本就是**执行**，而工作区是
 *  只读授权——插件不能写，但工作区里可能本来就有可执行文件（比如 `target/release/*.exe`）。
 *  不拦的话，「只读根」等于给了插件一条拉起任意程序的通道。产品需要的是「打开文档类
 *  文件」，不是「运行东西」；真要跑程序的路径是终端/Agent 工具，不在这扇窗里。 */
const OPEN_EXTERNAL_DENY_RE =
  /\.(exe|msi|msix|bat|cmd|com|scr|pif|cpl|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|jar|dll|lnk|reg|msc|application|appx)$/i;

/** 工作区文件句柄（ws.stat / ws.asset / ws.openExternal 共用）：根令牌 → 根内绝对路径。
 *  与 ws.read 同一套围栏（相对路径归一 + 拼接 + 根判定），不另开后门。 */
function resolveWorkspaceFile(
  binding: BridgeBinding,
  rootTokenValue: unknown,
  relPathValue: unknown,
  method: string,
): { rootToken: string; rootPath: string; relPath: string; absolute: string } {
  if (!binding.workspace) {
    throw new Error(`${method} 拒绝：插件未声明 app.workspace（工作区授权未开启）`);
  }
  const rootToken = reqStr(rootTokenValue, 'rootToken');
  const grant = resolveWorkspaceGrant(binding.windowId, binding.pluginName, rootToken);
  if (grant == null) throw new Error(`${method} 拒绝：工作区根令牌无效或已过期`);
  const relNorm = normalizeRelPath(reqStr(relPathValue, 'relPath'));
  if (relNorm == null || relNorm === '') {
    throw new Error(`${method} 拒绝：相对路径非法（必须是根内的文件路径）`);
  }
  const absolute = joinWorkspacePath(grant.rootPath, relNorm);
  if (absolute == null) throw new Error(`${method} 拒绝：路径越出工作区根`);
  return { rootToken, rootPath: grant.rootPath, relPath: relNorm, absolute };
}

/** 写租约快照落点：`<根>/.lantai/doc-history/<扁平相对路径>.<时间戳>.bak`。
 *  `.lantai` 是应用自己的目录（不在工作区树里冒充用户文件）；文件名过长时截断 +
 *  路径哈希后缀（Windows 255 字符上限）。 */
function snapshotPathFor(rootPath: string, absolutePath: string): string | null {
  const rel = relativeWorkspacePath(rootPath, absolutePath);
  if (rel == null || rel === '') return null;
  const flat = rel.replace(/\//g, '__');
  const suffix = contentRevision(rel).split('.').pop() ?? '0';
  const head = flat.length > 96 ? `${flat.slice(0, 96)}~${suffix}` : flat;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return joinWorkspacePath(rootPath, `.lantai/doc-history/${head}.${stamp}.bak`);
}

/** 宿主 → 窗：回执（ok=true 带 result——undefined 归一为 null；ok=false 带 error）。 */
function postResult(cw: Window, payload: Record<string, unknown>): void {
  try {
    cw.postMessage(payload, '*');
  } catch {
    // 窗已关（contentWindow 死引用）——回执丢弃即可
  }
}

/** 按 windowId 定向广播（批 2：改稿单裁决要回推到**发起它的那扇窗**，不打扰别的窗）。 */
export function postBridgeEventToWindow(
  windowId: string,
  event: WindowBridgeEvent,
  payload?: Record<string, unknown>,
): void {
  for (const [cw, binding] of bindings) {
    if (binding.windowId === windowId) postBridgeEvent(cw, event, windowId, payload);
  }
}

/** 宿主 → 窗：广播（bridge-ready / window-closing）。 */
export function postBridgeEvent(
  cw: Window,
  event: WindowBridgeEvent,
  windowId?: string,
  payload?: Record<string, unknown>,
): void {
  try {
    cw.postMessage({ protocol: WINDOW_BRIDGE_PROTOCOL, op: 'event', event, windowId, ...(payload ?? {}) }, '*');
  } catch {
    // 窗已关——尽力而为，丢即丢
  }
}

// ── 工作区变更 → 窗（v79）────────────────────────────────────────────
// 唯一变更源 = `workspace-fs-store`（fs_cap 写类成功后 bump；Agent 工具、宿主写、
// 本窗保存都走同一条口）。这里只做三件事：按根围栏过滤 → 换算相对路径 → 推
// `tree-changed` / `doc-changed`。不做节流——一轮里的连续写本来不多，窗侧按目录/标签合并。

let mutationUnsub: (() => void) | null = null;
/** 本窗自己发起的写：只抑制 `doc-changed`（自己写的回声不该被当成「外部改了」），
 *  `tree-changed` 照发——树刷新是无害且必要的。键 = `${windowId}\0${path}`。 */
const selfWrites = new Map<string, number>();

function markSelfWrite(windowId: string, path: string): void {
  selfWrites.set(`${windowId}\u0000${path}`, Date.now());
}

function consumeSelfWrite(windowId: string, path: string): boolean {
  const key = `${windowId}\u0000${path}`;
  if (!selfWrites.has(key)) return false;
  selfWrites.delete(key);
  return true;
}

function ensureMutationSubscription(): void {
  if (mutationUnsub) return;
  mutationUnsub = useWorkspaceFsStore.subscribe((state) => {
    const mutation = state.last;
    if (mutation) broadcastWorkspaceMutation(mutation);
  });
}

function dropMutationSubscriptionIfIdle(): void {
  if (bindings.size > 0 || !mutationUnsub) return;
  mutationUnsub();
  mutationUnsub = null;
}

/** 变更 → 各窗：树按根围栏过滤；只有**持有该文件文档令牌**的窗才收 `doc-changed`。 */
function broadcastWorkspaceMutation(mutation: WorkspaceFsMutation): void {
  const seen = new Set<string>();
  for (const binding of bindings.values()) {
    if (!binding.workspace || seen.has(binding.windowId)) continue;
    seen.add(binding.windowId);
    const grant = pendingWorkspaceGrant(binding.windowId);
    if (!grant) continue;
    // rename 两端目录都要刷新（旧路径那棵树也不少一片叶子）。
    for (const absolute of mutation.from ? [mutation.path, mutation.from] : [mutation.path]) {
      const rel = relativeWorkspacePath(grant.rootPath, absolute);
      if (rel == null || rel === '') continue;
      postBridgeEventToWindow(binding.windowId, 'tree-changed', { relPath: rel, kind: mutation.kind });
    }
    const rel = relativeWorkspacePath(grant.rootPath, mutation.path);
    if (rel != null && rel !== '' && hasDocumentGrantForPath(binding.windowId, binding.pluginName, mutation.path)) {
      // 自己刚写的那一份：回 doc-saved 就够了，不再当成「外部改了」报给同一扇窗。
      if (!consumeSelfWrite(binding.windowId, mutation.path)) {
        postBridgeEventToWindow(binding.windowId, 'doc-changed', { relPath: rel, kind: mutation.kind });
      }
    }
  }
}

/** 白名单分发：插件身份取自绑定（容器侧），params 只做形状校验。 */
async function invokeMethod(binding: BridgeBinding, method: string, params: unknown): Promise<unknown> {
  const p = (params ?? {}) as Record<string, unknown>;
  switch (method) {
    case 'fs.list':
      return binding.deps.fs.list(binding.pluginName, typeof p.path === 'string' ? p.path : '');
    case 'fs.read':
      return binding.deps.fs.read(binding.pluginName, reqStr(p.path, 'path'));
    case 'fs.write':
      return binding.deps.fs.write(binding.pluginName, reqStr(p.path, 'path'), reqStr(p.content, 'content'));
    case 'fs.delete':
      return binding.deps.fs.delete(binding.pluginName, reqStr(p.path, 'path'));
    case 'notify':
      binding.deps.notify(reqStr(p.text, 'text'));
      return null;
    // 文档通道（批 1 只读）：三道闸——能力声明 / 令牌 / 令牌绑窗（resolve 内判）。
    // 窗永远只说令牌，路径由令牌表解析：窗自报路径 ⇒ 等于任意读，这条不能破。
    case 'doc.read': {
      if (!binding.documents) {
        throw new Error('doc.read 拒绝：插件未声明 app.documents（文档通道未开启）');
      }
      const docToken = reqStr(p.docToken, 'docToken');
      const grant = resolveDocumentGrant(binding.windowId, binding.pluginName, docToken);
      if (grant == null) throw new Error('doc.read 拒绝：文档令牌无效或已过期');
      const text = await binding.deps.readDocument(grant.path);
      return { path: grant.path, text, rev: contentRevision(text) };
    }
    // 工作区授权（P1）：根令牌绑定窗/插件；窗只报 `relPath`，拼接与围栏在宿主。
    // `ws.list` 不签发文档令牌（列目录不该膨胀令牌表）；`ws.read` 读一份文件时
    // 顺带签发 docToken——后续保存走既有 doc.save 改稿单，不另开写通道。
    case 'ws.list': {
      if (!binding.workspace) {
        throw new Error('ws.list 拒绝：插件未声明 app.workspace（工作区授权未开启）');
      }
      const rootToken = reqStr(p.rootToken, 'rootToken');
      const grant = resolveWorkspaceGrant(binding.windowId, binding.pluginName, rootToken);
      if (grant == null) throw new Error('ws.list 拒绝：工作区根令牌无效或已过期');
      const relPath = typeof p.relPath === 'string' ? p.relPath : '';
      const relNorm = normalizeRelPath(relPath);
      if (relNorm == null) throw new Error('ws.list 拒绝：相对路径非法（禁绝对路径/回溯/反斜杠）');
      const absolute = joinWorkspacePath(grant.rootPath, relNorm);
      if (absolute == null) throw new Error('ws.list 拒绝：路径越出工作区根');
      const listDirectory = binding.deps.listDirectory;
      if (!listDirectory) throw new Error('ws.list 拒绝：宿主未装配目录列举能力');
      const entries = await listDirectory(absolute);
      return {
        entries: entries.map((entry) => ({
          name: entry.name,
          is_dir: entry.is_dir,
          size: entry.size ?? 0,
          relPath: relNorm ? `${relNorm}/${entry.name}` : entry.name,
        })),
      };
    }
    case 'ws.read': {
      if (!binding.workspace) {
        throw new Error('ws.read 拒绝：插件未声明 app.workspace（工作区授权未开启）');
      }
      const rootToken = reqStr(p.rootToken, 'rootToken');
      const grant = resolveWorkspaceGrant(binding.windowId, binding.pluginName, rootToken);
      if (grant == null) throw new Error('ws.read 拒绝：工作区根令牌无效或已过期');
      const relPath = reqStr(p.relPath, 'relPath');
      const relNorm = normalizeRelPath(relPath);
      if (relNorm == null || relNorm === '') {
        throw new Error('ws.read 拒绝：相对路径非法（必须是根内的文件路径）');
      }
      const absolute = joinWorkspacePath(grant.rootPath, relNorm);
      if (absolute == null) throw new Error('ws.read 拒绝：路径越出工作区根');
      const readWorkspaceFile = binding.deps.readWorkspaceFile ?? binding.deps.readDocument;
      const text = await readWorkspaceFile(absolute);
      const doc = issueDocumentGrant(binding.windowId, binding.pluginName, absolute, {
        rootToken,
        origin: 'workspace',
      });
      return { text, rev: contentRevision(text), docToken: doc.docToken, relPath: relNorm };
    }
    case 'ws.search': {
      if (!binding.workspace) {
        throw new Error('ws.search 拒绝：插件未声明 app.workspace（工作区授权未开启）');
      }
      const rootToken = reqStr(p.rootToken, 'rootToken');
      const grant = resolveWorkspaceGrant(binding.windowId, binding.pluginName, rootToken);
      if (grant == null) throw new Error('ws.search 拒绝：工作区根令牌无效或已过期');
      const query = typeof p.query === 'string' ? p.query : '';
      const mode = p.mode === 'content' ? 'content' : 'name';
      if (mode === 'content' && !query.trim()) {
        throw new Error('ws.search 拒绝：内容搜索需要非空 query');
      }
      const requested = typeof p.limit === 'number' ? Math.floor(p.limit) : 100;
      const limit = Math.max(1, Math.min(Number.isFinite(requested) ? requested : 100, 200));
      const search = binding.deps.searchWorkspace ?? defaultSearchWorkspace;
      const result = await search(grant.rootPath, query, mode, limit);
      return {
        hits: result.hits.slice(0, limit),
        truncated: result.truncated === true,
      };
    }
    case 'doc.follow': {
      if (!binding.documents) {
        throw new Error('doc.follow 拒绝：插件未声明 app.documents（文档通道未开启）');
      }
      const docToken = reqStr(p.docToken, 'docToken');
      const href = reqStr(p.href, 'href');
      const { target, relPath, rootToken } = resolveDocumentHref(binding, docToken, href);
      const doc = issueDocumentGrant(binding.windowId, binding.pluginName, target, {
        rootToken,
        origin: 'workspace',
      });
      return { docToken: doc.docToken, relPath };
    }
    case 'doc.asset': {
      if (!binding.documents) {
        throw new Error('doc.asset 拒绝：插件未声明 app.documents（文档通道未开启）');
      }
      const docToken = reqStr(p.docToken, 'docToken');
      const href = reqStr(p.href, 'href');
      const { target, relPath } = resolveDocumentHref(binding, docToken, href);
      const mime = mimeOfPath(target);
      const readAsset = binding.deps.readWorkspaceAsset ?? kernelReadFileBase64;
      const base64 = await readAsset(target);
      // 8 MiB 源文件上限（base64 膨胀约 4/3）；超限不把大 payload 推给窗。
      if (base64.length > 12_000_000) throw new Error('doc.asset 拒绝：资产超过 8 MiB');
      return { dataUrl: `data:${mime};base64,${base64}`, mime, relPath };
    }
    // 工作区文件元信息（v79）：树/标签判新鲜用——只回 size/mtime/rev，不读正文。
    case 'ws.stat': {
      const { relPath, absolute } = resolveWorkspaceFile(binding, p.rootToken, p.relPath, 'ws.stat');
      const statFile = binding.deps.statFile;
      if (!statFile) throw new Error('ws.stat 拒绝：宿主未装配文件元信息能力');
      const info = await statFile(absolute);
      return {
        relPath,
        size: info.size,
        isDir: info.isDir,
        mtime: info.mtime,
        rev: `${info.size}:${info.mtime}`,
      };
    }
    // 工作区资产（v79，非文本面）：图片/PDF 读成 data URL（8 MiB 源上限，同 doc.asset）。
    case 'ws.asset': {
      const { relPath, absolute } = resolveWorkspaceFile(binding, p.rootToken, p.relPath, 'ws.asset');
      const mime = mimeOfPath(absolute);
      const readAsset = binding.deps.readWorkspaceAsset ?? kernelReadFileBase64;
      const base64 = await readAsset(absolute);
      if (base64.length > 12_000_000) throw new Error('ws.asset 拒绝：资产超过 8 MiB');
      return { dataUrl: `data:${mime};base64,${base64}`, mime, relPath, bytes: base64.length };
    }
    // 非文本出口（v79）：交系统默认程序打开。此前窗只能弹一句「请走系统程序」，
    // 用户还得自己去资源管理器找——这句提示现在真兑现了。
    case 'ws.openExternal': {
      const { relPath, absolute } = resolveWorkspaceFile(binding, p.rootToken, p.relPath, 'ws.openExternal');
      if (OPEN_EXTERNAL_DENY_RE.test(absolute)) {
        throw new Error('ws.openExternal 拒绝：可执行/脚本文件不交系统程序打开（请用编辑器或终端）');
      }
      const openWithSystem = binding.deps.openWithSystem ?? kernelOpenWithSystem;
      const opened = await openWithSystem(absolute);
      return { relPath, path: opened };
    }
    case 'doc.openExternal': {
      if (!binding.documents) {
        throw new Error('doc.openExternal 拒绝：插件未声明 app.documents（文档通道未开启）');
      }
      const docToken = reqStr(p.docToken, 'docToken');
      const grant = resolveDocumentGrant(binding.windowId, binding.pluginName, docToken);
      if (grant == null) throw new Error('doc.openExternal 拒绝：文档令牌无效或已过期');
      if (OPEN_EXTERNAL_DENY_RE.test(grant.path)) {
        throw new Error('doc.openExternal 拒绝：可执行/脚本文件不交系统程序打开（请用编辑器或终端）');
      }
      const openWithSystem = binding.deps.openWithSystem ?? kernelOpenWithSystem;
      const opened = await openWithSystem(grant.path);
      return { path: opened };
    }
    // 文档通道（批 2 写回）：门口与 doc.read 同三道（能力 / 令牌 / 绑窗），再多一道
    // 「一窗一笔待审」——同一扇窗不许同时挂两张改稿单（会在用户面前互相打架）。
    // **不直接落盘**：交单后立刻回 pending-review，用户批准才写（写盘调用零次是默认态）。
    //
    // v79 写租约：本窗对该路径持有租约 ⇒ **直写**（写前快照到 `.lantai/doc-history/`），
    // 回 `{status:'saved'}`。租约只能由用户在确认面勾选「信任本窗」产生，插件无法自授。
    case 'doc.save': {
      if (!binding.documents) {
        throw new Error('doc.save 拒绝：插件未声明 app.documents（文档通道未开启）');
      }
      const docToken = reqStr(p.docToken, 'docToken');
      const grant = resolveDocumentGrant(binding.windowId, binding.pluginName, docToken);
      if (grant == null) throw new Error('doc.save 拒绝：文档令牌无效或已过期');
      const path = grant.path;
      if (hasPendingReviewForWindow(binding.windowId)) {
        throw new Error('doc.save 拒绝：本窗已有一张待审改稿单');
      }
      const content = reqStr(p.content, 'content');
      const before = await binding.deps.readDocument(path);
      const baseRev = typeof p.baseRev === 'string' ? p.baseRev : null;
      if (baseRev != null && contentRevision(before) !== baseRev) {
        return { status: 'conflict', path, currentRev: contentRevision(before) };
      }
      const summary = summarizeDocumentDiff(before, content);
      if (summary.added === 0 && summary.removed === 0) return { status: 'unchanged', path };

      if (hasDocumentLease(binding.windowId, binding.pluginName, path)) {
        const rootGrant = grant.rootToken
          ? resolveWorkspaceGrant(binding.windowId, binding.pluginName, grant.rootToken)
          : null;
        const snapshotPath = rootGrant ? snapshotPathFor(rootGrant.rootPath, path) : null;
        let snapshot: { ok: boolean; path?: string; error?: string } = {
          ok: false,
          error: '该文档没有工作区根，未做写前快照',
        };
        if (snapshotPath) {
          const writeSnapshot = binding.deps.writeSnapshot;
          if (!writeSnapshot) {
            snapshot = { ok: false, error: '宿主未装配快照能力' };
          } else {
            try {
              await writeSnapshot(snapshotPath, before);
              snapshot = { ok: true, path: snapshotPath };
            } catch (e) {
              // 快照失败不挡住用户的保存，但**不静默**：随回执/事件报给窗。
              snapshot = { ok: false, error: errText(e) };
            }
          }
        }
        markSelfWrite(binding.windowId, path);
        await binding.deps.writeDocument(path, content);
        const rev = contentRevision(content);
        postBridgeEventToWindow(binding.windowId, 'doc-saved', {
          path,
          rev,
          leased: true,
          snapshot,
        });
        return { status: 'saved', path, rev, leased: true, snapshot };
      }

      const canLease = grant.rootToken != null;
      const { reviewId, decision } = requestDocumentReview({
        windowId: binding.windowId,
        pluginName: binding.pluginName,
        path,
        content,
        added: summary.added,
        removed: summary.removed,
        diff: summary.text,
        // 没有工作区根就做不了写前快照 —— 不给「信任本窗」勾选，免得勾了却次次告警。
        canTrust: canLease,
      });
      const windowId = binding.windowId;
      void decision
        .then(async ({ approved, trust }) => {
          if (!approved) {
            postBridgeEventToWindow(windowId, 'doc-rejected', { reviewId, path, reason: 'rejected' });
            return;
          }
          try {
            if (trust && canLease) grantDocumentLease(windowId, binding.pluginName, path);
            markSelfWrite(windowId, path);
            await binding.deps.writeDocument(path, content);
            postBridgeEventToWindow(windowId, 'doc-saved', {
              reviewId,
              path,
              rev: contentRevision(content),
              leased: trust && canLease,
            });
          } catch (e) {
            postBridgeEventToWindow(windowId, 'doc-rejected', { reviewId, path, reason: errText(e) });
          }
        })
        .catch(() => undefined);
      return {
        status: 'pending-review',
        reviewId,
        path,
        added: summary.added,
        removed: summary.removed,
        diff: summary.text,
      };
    }
    default:
      throw new Error(
        `方法 "${method}" 不在白名单（默认最小集 fs.list/fs.read/fs.write/fs.delete/notify + doc.read/doc.save/doc.follow/doc.asset/doc.openExternal + ws.list/ws.read/ws.search/ws.stat/ws.asset/ws.openExternal——按需申请）`,
      );
  }
}

async function handleHostMessage(ev: MessageEvent): Promise<void> {
  const data: unknown = ev.data;
  if (data == null || typeof data !== 'object') return;
  const msg = data as Record<string, unknown>;
  if (msg.protocol !== WINDOW_BRIDGE_PROTOCOL) return;
  const source = ev.source;
  const binding = source != null ? bindings.get(source as Window) : undefined;
  if (!binding) return; // 未绑定窗（或已关）——静默丢弃
  const reqId = msg.reqId;
  if (msg.op !== 'call' || typeof msg.method !== 'string' || typeof reqId !== 'number') {
    postResult(source as Window, {
      protocol: WINDOW_BRIDGE_PROTOCOL,
      op: 'result',
      reqId: typeof reqId === 'number' ? reqId : -1,
      ok: false,
      error: 'malformed request（期望 { protocol, op:"call", reqId:number, method, params }）',
    });
    return;
  }
  const cw = source as Window;
  try {
    const result = await invokeMethod(binding, msg.method, msg.params);
    postResult(cw, {
      protocol: WINDOW_BRIDGE_PROTOCOL,
      op: 'result',
      reqId,
      ok: true,
      result: result === undefined ? null : result,
    });
  } catch (e) {
    postResult(cw, {
      protocol: WINDOW_BRIDGE_PROTOCOL,
      op: 'result',
      reqId,
      ok: false,
      error: errText(e),
    });
  }
}

/** 视口容器绑定窗（iframe onLoad 时调）：contentWindow → 插件身份。
 *  deps 缺省真源（fs = pluginDataFs，notify = 状态栏通知）。 */
export function bindBridgeWindow(
  cw: Window,
  pluginName: string,
  windowId: string,
  deps: WindowBridgeDeps = defaultWindowBridgeDeps(),
  capabilities: { documents?: boolean; workspace?: boolean } = {},
): void {
  bindings.set(cw, {
    pluginName,
    windowId,
    deps,
    documents: capabilities.documents === true,
    workspace: capabilities.workspace === true,
  });
  ensureListener();
  ensureMutationSubscription();
}

/** 视口容器解绑（iframe 卸载/关窗时调）。 */
export function unbindBridgeWindow(cw: Window): void {
  const binding = bindings.get(cw);
  bindings.delete(cw);
  if (binding) {
    for (const key of selfWrites.keys()) {
      if (key.startsWith(`${binding.windowId}\u0000`)) selfWrites.delete(key);
    }
  }
  dropListenerIfIdle();
  dropMutationSubscriptionIfIdle();
}

/** 测试复位（vitest 同 worker 模块态跨用例共享——防串味）。 */
export function resetWindowBridgeForTests(): void {
  bindings.clear();
  selfWrites.clear();
  if (listener && typeof window !== 'undefined') {
    window.removeEventListener('message', listener);
  }
  listener = null;
  dropMutationSubscriptionIfIdle();
}
