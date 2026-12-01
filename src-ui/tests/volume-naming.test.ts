// @vitest-environment happy-dom

// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT

// 卷名收口（2026-09-18）行为面 —— 三条纪律见 `src/state/volume-name.ts` 头注：
//   ① 卷名 = **一个字段**（空 = 未命名）；数字名不是写入值，只是显示兜底（档号）；
//   ② 首条来文命名只有一条规则（活路径「每轮末」与读盘路径同判同派生）；
//   ③ 手起的名重开不被打回（旧读盘判据「凡以『案卷 』开头即打回」已拆）。
//
// 用户操作序列：起卷 → 打字跑完一轮 → 改名 → 重启重开。

import './helpers/kernel-registry';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheText, logText } from './helpers/session-files';

const H = vi.hoisted(() => ({
  kernelFs: null as null | ReturnType<typeof import('./helpers/kernel-fs').createKernelFsMock>,
}));

vi.mock('../src/rpc-contract', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/rpc-contract')>();
  H.kernelFs = (await import('./helpers/kernel-fs')).createKernelFsMock();
  return { ...actual, ...H.kernelFs.overrides };
});

vi.mock('highlight.js', () => ({ default: { highlightElement: vi.fn() } }));

import { agentSessionState } from '../src/agent/agent-session-state';
import { ChatCore } from '../src/app/chat/chat-core';
import { useShellStore } from '../src/app/shell-store';
import { getSessionStore } from '../src/state/session-store';
import { volumeDisplayName } from '../src/state/volume-name';
import * as Session from '../src/ui/chat-session';
import { getChatStore } from '../src/ui/chat-store';
import * as Stream from '../src/ui/chat-stream';
import { bumpWorkspaceEpoch } from '../src/workspace-scope';
import { ensureProductionChannelsBooted } from './helpers/composition-boot';

await ensureProductionChannelsBooted();

const WS = 'D:/name-ws';
const ROOT = `${WS}/.lantai/sessions`;

/** 面板桩：无句柄工厂（建卷/开卷是纯数据操作——句柄不是前置条件）。 */
function createPanel(): ChatCore {
  const panel = new ChatCore();
  panel.setProjectPath(WS);
  panel.setAgent({
    getSession: () => [{ role: 'system', content: 'sys' }],
    setSession: vi.fn(),
    dispose: vi.fn(),
    cascadeAbort: vi.fn(),
  } as never);
  panel.setAgentFactory(async () => null);
  return panel;
}

/** 旧档形态：**头行带 label**（历史写入值）——「读面不认它」的回归夹具。 */
function logWithLegacyHeaderLabel(id: number, label: string, firstUser: string): string {
  const lines = logText(id, [
    { role: 'system', content: 'sys' },
    { role: 'user', content: firstUser },
  ]).split('\n');
  lines[0] = JSON.stringify({ type: 'session', version: 1, id, createdAt: '2026-01-01T00:00:00Z', label });
  return lines.join('\n');
}

/** 一卷盘上形态：事件日志 + 投影缓存（**卷名的家**）。 */
function seedVolume(id: number, opts: { cacheLabel?: string; firstUser?: string; headerLabel?: string } = {}): void {
  const firstUser = opts.firstUser ?? `第 ${id} 卷的首条来文`;
  H.kernelFs!.fs.setFile(
    `${ROOT}/${id}.ndjson`,
    opts.headerLabel
      ? logWithLegacyHeaderLabel(id, opts.headerLabel, firstUser)
      : logText(id, [
          { role: 'system', content: 'sys' },
          { role: 'user', content: firstUser },
        ]),
  );
  if (opts.cacheLabel !== undefined) {
    H.kernelFs!.fs.setFile(`${ROOT}/${id}.json`, cacheText(id, { label: opts.cacheLabel }));
  }
}

describe('卷名收口：一个字段（空 = 未命名），数字名只是显示兜底', () => {
  beforeEach(() => {
    localStorage.clear();
    useShellStore.setState({ projectPath: '' });
    H.kernelFs!.fs.files.clear();
    H.kernelFs!.fs.dirs.clear();
    H.kernelFs!.fs.writes.length = 0;
    H.kernelFs!.fs.fail = {};
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('起卷 = 未命名（不写数字名）；显示名按档号兜底', async () => {
    const panel = createPanel();
    await panel.createNewSession();

    const sessions = Session.getSessions(panel.panelId);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].label).toBe(''); // 真源 = 空；「案卷 N」不进字段
    expect(sessions[0].labelSource).toBeUndefined(); // 没起过名 ⇒ 来源未知
    expect(volumeDisplayName(sessions[0].label, sessions[0].id)).toBe(`案卷 ${sessions[0].id}`);
  });

  it('轮末兜底：以首条来文命名该卷', async () => {
    const panel = createPanel();
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    // 该卷句柄（首轮刚跑完：会话里已有来文）
    agentSessionState.setAgent(panel.panelId, sid, {
      getSession: () => [{ role: 'user', content: '把卷名收口成一份真源' }],
    } as never);

    Session.autoTitleSessionIfDefault(panel.panelId, sid);

    expect(Session.getSessions(panel.panelId)[0].label).toBe('把卷名收口成一份真源');
    expect(Session.getSessions(panel.panelId)[0].labelSource).toBe('derived');
  });

  it('已命名的卷不被自动命名覆盖（改名是用户的决定）', async () => {
    const panel = createPanel();
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    panel.renameSession(sid, '手起的名');
    agentSessionState.setAgent(panel.panelId, sid, {
      getSession: () => [{ role: 'user', content: '后来的来文' }],
    } as never);

    Session.autoTitleSessionIfDefault(panel.panelId, sid);

    expect(Session.getSessions(panel.panelId)[0].label).toBe('手起的名');
    expect(Session.getSessions(panel.panelId)[0].labelSource).toBe('user');
  });

  it('改名来源缺省记 user（自动命名不得越过人手），显式 derived 才是可覆盖的自动名', async () => {
    const panel = createPanel();
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    const store = getSessionStore(panel.panelId);

    store.getState().renameSession(sid, '自动派生', 'derived');
    expect(Session.getSessions(panel.panelId)[0].labelSource).toBe('derived');

    store.getState().renameSession(sid, '人手改名');
    expect(Session.getSessions(panel.panelId)[0].label).toBe('人手改名');
    expect(Session.getSessions(panel.panelId)[0].labelSource).toBe('user');
  });

  it('重启重开：手起的名（含以「案卷 」开头）不被当成默认名打回', async () => {
    // 旧读盘判据（/^(?:会话|案卷) /）会把这个名字当默认名丢掉 → 变成「首条来文」
    seedVolume(12, { cacheLabel: '案卷 归档 2026', firstUser: '首条来文' });

    const panel = createPanel();
    await panel.loadSessionFromDisk(WS, 12);

    expect(Session.getSessions(panel.panelId)[0].label).toBe('案卷 归档 2026');
  });

  it('旧存档的默认名（案卷 N）当未命名：重开按首条来文命名', async () => {
    seedVolume(13, { cacheLabel: '案卷 13', firstUser: '旧卷的首条来文' });

    const panel = createPanel();
    await panel.loadSessionFromDisk(WS, 13);

    expect(Session.getSessions(panel.panelId)[0].label).toBe('旧卷的首条来文');
  });

  it('日志头行的 label 不再冒充卷名（陈旧副本不采信）', async () => {
    // 无投影缓存（名字的家）——头行有 label 也不认；未命名 → 按首条来文派生
    seedVolume(15, { headerLabel: '旧头行名', firstUser: '旧档首条来文' });

    const panel = createPanel();
    await panel.loadSessionFromDisk(WS, 15);

    expect(Session.getSessions(panel.panelId)[0].label).toBe('旧档首条来文');
  });

  it('卷清单行带原样卷名（空 = 未命名）——显示兜底不写进数据面', async () => {
    seedVolume(21, { cacheLabel: '' });
    seedVolume(22, { cacheLabel: '有名卷' });

    const panel = createPanel();
    const rows = await panel.listSavedSessions(WS);

    expect(rows.find((r) => r.id === 21)?.label).toBe('');
    expect(rows.find((r) => r.id === 22)?.label).toBe('有名卷');
    // 侧栏合流后仍由呈现层兜底（数据面留空，显示才有唯一出处）
    expect(volumeDisplayName(rows.find((r) => r.id === 21)?.label, 21)).toBe('案卷 21');
  });
});

// ── B 批（2026-10-31）：派生名补一次模型概括 ──
// 调用面 = ChatAgentHandle 的旁路能力位 `callSideLLM`（用例用可控 deferred 桩，
// 考的是「在途时用户改名 / epoch 变了 / 调用失败」三条纪律，不是模型质量）。

/** 可控旁路调用：resolve / reject 由用例掌握，考「在途」语义。 */
function deferredSideCall(): {
  promise: Promise<{ text: string; maxTokens: number }>;
  resolve: (value: { text: string; maxTokens: number }) => void;
  reject: (reason: unknown) => void;
} {
  let resolve!: (value: { text: string; maxTokens: number }) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<{ text: string; maxTokens: number }>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** 让 fire-and-forget 的续段（await 之后）跑完。 */
const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

describe('卷名概括（B 批）：derived 名补一次模型概括', () => {
  beforeEach(() => {
    localStorage.clear();
    useShellStore.setState({ projectPath: '' });
    H.kernelFs!.fs.files.clear();
    H.kernelFs!.fs.dirs.clear();
    H.kernelFs!.fs.writes.length = 0;
    H.kernelFs!.fs.fail = {};
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  /** 起一卷 → 手工置「派生名」→ 装可控旁路句柄（首条来文固定，判据不参与本组）。 */
  async function seedDerived(label: string, sideCall: unknown) {
    const panel = createPanel();
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    const store = getSessionStore(panel.panelId);
    store.getState().renameSession(sid, label, 'derived');
    agentSessionState.setAgent(panel.panelId, sid, {
      getSession: () => [{ role: 'user', content: '把卷名收口成一份真源' }],
      callSideLLM: sideCall,
    } as never);
    return { panel, sid, store };
  }

  it('结果落地换成模型题名；发起即记账，后续轮次不再重试', async () => {
    const side = deferredSideCall();
    const sideCall = vi.fn(() => side.promise);
    const { panel, sid, store } = await seedDerived('把卷名收口成一份真源', sideCall);

    Session.autoTitleSessionIfDefault(panel.panelId, sid);
    expect(store.getState().sessions[0].labelSource).toBe('refined'); // 尝试即记账
    Session.autoTitleSessionIfDefault(panel.panelId, sid); // 第二轮不得重烧

    side.resolve({ text: '**卷名收口**\n说明：这次改的是命名派生。', maxTokens: 8192 });
    await flush();

    expect(sideCall).toHaveBeenCalledTimes(1);
    expect(store.getState().sessions[0].label).toBe('卷名收口');
    expect(store.getState().sessions[0].labelSource).toBe('refined');
  });

  it('飞行中用户改名：结果不落地（user 优先）', async () => {
    const side = deferredSideCall();
    const { panel, sid, store } = await seedDerived('派生名', () => side.promise);

    Session.autoTitleSessionIfDefault(panel.panelId, sid);
    panel.renameSession(sid, '人手改名');
    side.resolve({ text: '模型题名', maxTokens: 8192 });
    await flush();

    expect(store.getState().sessions[0].label).toBe('人手改名');
    expect(store.getState().sessions[0].labelSource).toBe('user');
  });

  it('调用失败：保留派生名、来源记 refined、不重试', async () => {
    const side = deferredSideCall();
    const sideCall = vi.fn(() => side.promise);
    const { panel, sid, store } = await seedDerived('派生名', sideCall);

    Session.autoTitleSessionIfDefault(panel.panelId, sid);
    side.reject(new Error('backend down'));
    await flush();

    expect(store.getState().sessions[0].label).toBe('派生名');
    expect(store.getState().sessions[0].labelSource).toBe('refined');

    Session.autoTitleSessionIfDefault(panel.panelId, sid);
    expect(sideCall).toHaveBeenCalledTimes(1);
  });

  it('跨工作区在途：epoch 变了就丢弃结果（INVARIANTS #12）', async () => {
    const side = deferredSideCall();
    const { panel, sid, store } = await seedDerived('派生名', () => side.promise);

    Session.autoTitleSessionIfDefault(panel.panelId, sid);
    bumpWorkspaceEpoch();
    side.resolve({ text: '模型题名', maxTokens: 8192 });
    await flush();

    expect(store.getState().sessions[0].label).toBe('派生名');
    expect(store.getState().sessions[0].labelSource).toBe('refined');
  });
});

// ── 发送面即概括 + 落地即落盘（2026-11-26）──
// 旧落点 = 整轮 loop 收尾（finishTurn）：工具调用多的一轮要等几分钟才改名。
// 现在发送那一拍就发起（首句已在手，不必等它进 session），题名回包即写盘
// （旁路调用晚于轮末 autosave，等不到「下一次保存」）。

/** 发送面装配：真 ChatCore + 最小句柄（run 落一条来文；旁路调用由用例掌握）。
 *  `pendingRun` = 让首轮挂在受控 promise 上——用例据此断言「整轮还没跑完」。 */
function createSendPanel(
  sideCall: () => Promise<{ text: string; maxTokens: number }>,
  opts?: { pendingRun?: Array<() => void> },
) {
  const panel = new ChatCore();
  panel.setProjectPath(WS);
  const session: Array<{ role: string; content: string }> = [{ role: 'system', content: 'sys' }];
  const handle = {
    id: 'send-surface-agent',
    getSession: () => session,
    setSession: (msgs: Array<{ role: string; content: string }>) => {
      session.length = 0;
      session.push(...msgs);
    },
    setUiSessionId: vi.fn(),
    dispose: vi.fn(),
    cascadeAbort: vi.fn(),
    run: async (_signal: AbortSignal, text: string) => {
      session.push({ role: 'user', content: text });
      if (opts?.pendingRun) await new Promise<void>((resolve) => opts.pendingRun!.push(resolve));
    },
    callSideLLM: vi.fn(sideCall),
  };
  panel.setAgentFactory(async () => handle as never);
  return { panel, handle };
}

/** 给落盘写链（enqueue → save_volume）一拍。 */
const tick = (ms = 30): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('发送面即概括（2026-11-26）：不等到整轮 loop 收尾', () => {
  beforeEach(() => {
    localStorage.clear();
    useShellStore.setState({ projectPath: '' });
    H.kernelFs!.fs.files.clear();
    H.kernelFs!.fs.dirs.clear();
    H.kernelFs!.fs.writes.length = 0;
    H.kernelFs!.fs.fail = {};
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('发送那一拍：整轮还挂着，概括已发起；回包即落名（不必等 loop 收尾）', async () => {
    const side = deferredSideCall();
    const sideCall = vi.fn(() => side.promise);
    const pending: Array<() => void> = [];
    const { panel } = createSendPanel(sideCall, { pendingRun: pending });
    await panel.createNewSession();
    getChatStore(panel.panelId).input.getState().setInputText('把卷名收口成一份真源');

    const sending = panel.sendMessage();
    await tick(40); // 首轮挂在受控 promise 上：这一拍整轮**还没跑完**

    // 发送即派生（旧行为），且**同拍**已发起概括（发起即记账 refined）
    const midTurn = Session.getSessions(panel.panelId)[0];
    expect(midTurn.label).toBe('把卷名收口成一份真源');
    expect(midTurn.labelSource).toBe('refined');
    expect(sideCall).toHaveBeenCalledTimes(1);

    side.resolve({ text: '卷名收口', maxTokens: 8192 });
    await flush();
    // 轮次仍挂着，题名已经落地——旧实现在这里还是 28 字派生名
    expect(Session.getSessions(panel.panelId)[0].label).toBe('卷名收口');

    pending[0]?.();
    await sending;
  });

  it('题名落地即落盘：盘上不再停在派生名（不等下一次 autosave）', async () => {
    const { panel } = createSendPanel(async () => ({ text: '模型题名', maxTokens: 8192 }));
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    getChatStore(panel.panelId).input.getState().setInputText('把卷名收口成一份真源');

    await panel.sendMessage();
    await tick();

    const written = H.kernelFs!.fs.files.get(`${ROOT}/${sid}.json`);
    expect(written, '题名落地后没有写盘——重启会退回派生名且不再概括').toBeTruthy();
    expect((JSON.parse(written!) as { label?: string }).label).toBe('模型题名');
  });

  it('题名真的换了名字：onLanded 带着最终题名回调（调用方据此落盘）', async () => {
    const panel = createPanel();
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    const side = deferredSideCall();
    const onLanded = vi.fn();
    agentSessionState.setAgent(panel.panelId, sid, {
      getSession: () => [{ role: 'user', content: '把卷名收口成一份真源' }],
      callSideLLM: () => side.promise,
    } as never);

    Session.autoTitleSessionIfDefault(panel.panelId, sid, { firstText: '把卷名收口成一份真源', onLanded });
    side.resolve({ text: '卷名收口', maxTokens: 8192 });
    await flush();

    expect(onLanded).toHaveBeenCalledTimes(1);
    expect(onLanded).toHaveBeenCalledWith('卷名收口');
  });

  it('轮末兜底：题名落地同样立即落盘（流上下文的按卷落盘接线）', async () => {
    const { panel, handle } = createSendPanel(async () => ({ text: '模型题名', maxTokens: 8192 }));
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    // 兜底入口条件：卷名已派生、尚未概括（发送面没命名成功的卷）
    getSessionStore(panel.panelId).getState().renameSession(sid, '派生占位', 'derived');
    // 空卷不落盘（saveSessionById 判据）——补一条来文
    handle.getSession().push({ role: 'user', content: '把卷名收口成一份真源' });

    const ctx = (panel as unknown as { _streamCtxFor(s: number | null): Stream.StreamContext })._streamCtxFor(sid);
    Stream.finishTurn(ctx);
    await flush();
    await tick();

    const written = H.kernelFs!.fs.files.get(`${ROOT}/${sid}.json`);
    expect(written, '轮末兜底的题名只留在内存——流上下文少接 saveSessionById').toBeTruthy();
    expect((JSON.parse(written!) as { label?: string }).label).toBe('模型题名');
  });

  it('回包与派生名相同：不写、不回调（免版式抖动）', async () => {
    const panel = createPanel();
    await panel.createNewSession();
    const sid = Session.getSessions(panel.panelId)[0].id;
    const side = deferredSideCall();
    const onLanded = vi.fn();
    agentSessionState.setAgent(panel.panelId, sid, {
      getSession: () => [{ role: 'user', content: '把卷名收口成一份真源' }],
      callSideLLM: () => side.promise,
    } as never);

    Session.autoTitleSessionIfDefault(panel.panelId, sid, { firstText: '把卷名收口成一份真源', onLanded });
    side.resolve({ text: '把卷名收口成一份真源', maxTokens: 8192 });
    await flush();

    expect(onLanded).not.toHaveBeenCalled();
    expect(Session.getSessions(panel.panelId)[0].label).toBe('把卷名收口成一份真源');
  });
});
