// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT

// 卷名维护（首条来文派生 + 一次模型概括）
// 从 ui/chat-session.ts 按既有分区拆出（2026-11-06 上帝文件治理·第 1 刀）——
// 行为零变更，公开面由 ui/chat-session.ts 原样再导出。
//
// 2026-11-26：**模型概括提前到发送那一拍**。概括只依赖「本卷首条来文」这一句话，
// 而发送面（chat-core 的 onStart）本来就握着它——旧落点在整轮 loop 收尾之后，
// 工具调用多的一轮要等几分钟才改名。现在发送即发起（与主请求并发，压缩摘要早
// 就是同一 provider 的并发先例）；轮末那一拍降为**兜底**（首句为空 / 恢复卷）。
// 题名落地后由调用方的 `onLanded` 立即落盘（旁路调用等不到下一轮 autosave）。

import { agentSessionState } from '../../../agent/agent-session-state';
import type { ChatAgentHandle } from '../../../agent/chat-agent-handle';
import { log } from '../../../agent/logger';
import type { ChatSessionMeta } from '../../../state/session-store';
import { deriveVolumeLabel, isUnnamedVolumeLabel, normalizeVolumeLabel } from '../../../state/volume-name';
import { buildVolumeTitlePrompt, parseVolumeTitleReply } from '../../../state/volume-title';
import { getChatStore } from '../../../ui/chat-store';
import { getWorkspaceEpoch, isCurrentEpoch } from '../../../workspace-scope';
import { inheritedMessageCount } from '../session-log-store';
import { isInternalMessage } from './session-types';

/** 自动命名的两个可选面（发送面 / 轮末共用，2026-11-26）。
 *  · `firstText`：首条来文**已在手**——发送那一拍它还没进 agent session（`agent.run`
 *    内部才 append），显式传入才能在同一拍派生 + 发起概括；
 *  · `onLanded`：模型题名**真的换了名字**之后回调（调用方据此立即落盘）。 */
export interface VolumeTitleHooks {
  firstText?: string;
  onLanded?: (title: string) => void;
}

/** 本卷**自己的**首条来文：跳过继承前缀（枝卷）与内部注入（压缩摘要 / 记忆快照）。
 *  命名与概括共用同一判据——枝卷拿继承来的父卷首句起名是这个函数收口前的病灶。
 *  ⚡ 2026-11-18：记忆快照改 durable 后**真的会进 session**，不再只是瞬时尾部——
 *  它落在系统提示之后、用户首句之前，不过滤就会「拿记忆库当卷名」。
 *  判据复用 `isInternalMessage` 那一把尺子（与恢复/导出/撤回定位同源）。 */
function ownFirstUserText(agent: ChatAgentHandle): string | null {
  const own = agent.getSession().slice(inheritedMessageCount(agent.sessionLog));
  const first = own.find((m) => m.role === 'user' && m.content && !isInternalMessage(m.content));
  return first?.content ?? null;
}

/** 若会话**尚未命名**（空名，或旧存档遗留的默认名「案卷 N」/"会话 N"），则从第一
 *  条用户消息自动命名，并在**同一拍**发起一次模型概括（2026-11-26：概括不再等
 *  整轮 loop 收尾——它只需要首句，发送面已经有）。两个调用点：
 *  ① 发送起轮（chat-core 的 onStart，传 `firstText`）—— 主力时机；
 *  ② 每轮收尾（chat-stream 的 finishTurn）—— 兜底：发送面没命名成功的卷（纯图轮 /
 *     恢复卷）才走得到这里；已命名卷只补「派生名 → 模型题名」这一件事。
 *  sid 指定轮次所属卷（并发会话：后台卷跑完只命名自己）；缺省 = 活跃卷（遗留语义）。
 *  判据与派生都是 state/volume-name 的**同一把尺子**（与读盘路径同判——收口前
 *  这里严「\d+$」、读盘路径松「案卷␣前缀」，同一个名两条路答得不一样）。
 *  **枝卷只认自己的首条来文**（`inheritedMessageCount`）：继承来的前缀是父卷的复制，
 *  拿它起名 = 子卷顶着父卷的名（真机验收报的「卷名乱套」）。 */
export function autoTitleSessionIfDefault(storeId: string, sid?: number, hooks: VolumeTitleHooks = {}): void {
  const st = getChatStore(storeId).sess.getState();
  const { sessions, activeIdx } = st;
  const targetSid = sid ?? sessions[activeIdx]?.id;
  if (targetSid == null) return;
  const idx = sessions.findIndex((x) => x.id === targetSid);
  if (idx < 0) return;
  const s = sessions[idx];
  if (!s) return;

  // 已有名：只剩「派生名补一次模型概括」这一件事（B 批）——来源判据在
  // `refineVolumeTitleIfDerived` 内部（user 永不覆盖 / refined 不重试）。
  // ⚠ 不传 hooks.firstText：发送面手里的可能是**后来那句话**，题名依据只能是本卷首条来文。
  if (!isUnnamedVolumeLabel(s.label)) {
    refineVolumeTitleIfDerived(storeId, s.id, { onLanded: hooks.onLanded });
    return;
  }

  let firstText = hooks.firstText?.trim() ?? '';
  if (!firstText) {
    const agent = agentSessionState.getAgent(storeId, s.id);
    if (!agent) return;
    firstText = ownFirstUserText(agent) ?? '';
  }
  if (!firstText) return;

  const derived = deriveVolumeLabel(firstText);
  if (!derived) return;
  // 来源 = derived（2026-10-31 C 批）：只有本进程内派生出来的名字才允许被后续
  // 自动概括覆盖；人手改名走 `renameSession` 的同源字段写 `user`。
  const updated = sessions.map(
    (x, i): ChatSessionMeta => (i === idx ? { ...x, label: derived, labelSource: 'derived' } : x),
  );
  getChatStore(storeId).sess.setState({ sessions: updated });
  refineVolumeTitleIfDerived(storeId, s.id, { firstText, onLanded: hooks.onLanded });
}

/** 卷名维护之二（B 批，2026-10-31）：给刚派生的卷补一次模型概括。
 *
 *  只对 `labelSource === 'derived'` 的卷发生**一次**：发起即把来源记成 `refined`
 *  （= 已尝试；失败也不重试，否则每轮末都会重烧一次调用）。用户改名（`user`）永不覆盖。
 *
 *  纪律：
 *   - 不阻塞（`void` 发起；失败只 warn、保留派生名、不弹 toast）；
 *   - **发起时机 = 发送那一拍**（2026-11-26；轮末只剩兜底）——与主请求并发，压缩摘要
 *     本就在轮中调同一 provider，先例成立；
 *   - 落地前 CAS：来源仍是 `refined` 且名字没被换过——用户中途改名则结果丢弃；
 *   - 跨工作区在途按 epoch 丢弃（INVARIANTS #12，与 autoSave 同族）；
 *   - **usage 不入卷账**（旁路调用不是上下文构成），只落一行日志。 */
export function refineVolumeTitleIfDerived(storeId: string, sessionId: number, hooks: VolumeTitleHooks = {}): void {
  const sess = getChatStore(storeId).sess;
  const target = sess.getState().sessions.find((x) => x.id === sessionId);
  if (target?.labelSource !== 'derived') return;

  const agent = agentSessionState.getAgent(storeId, sessionId);
  if (!agent) return;
  const sideCall = agent.callSideLLM?.bind(agent);
  if (!sideCall) return;
  // 发送面递进来的首句优先（那一拍它还不在 session 里）；否则从本卷自己的首条来文取。
  const firstText = hooks.firstText?.trim() || ownFirstUserText(agent);
  if (!firstText) return;

  // 发起即记账：同卷不再重复概括（失败也不重试）。
  const attempted = target.label;
  sess.getState().renameSession(sessionId, attempted, 'refined');

  const epoch = getWorkspaceEpoch();
  const controller = new AbortController();
  const { system, user } = buildVolumeTitlePrompt(firstText);
  const startedAt = Date.now();
  void (async () => {
    try {
      const call = await sideCall(controller.signal, [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ]);
      log.info('chat', 'volume title llm response', {
        session_id: sessionId,
        max_tokens: call.maxTokens,
        text_chars: call.text.length,
        prompt_tokens: call.usage?.prompt_tokens,
        completion_tokens: call.usage?.completion_tokens,
        cache_hit_tokens: call.usage?.cache_hit_tokens,
        elapsed_ms: Math.round(Date.now() - startedAt),
      });
      const title = normalizeVolumeLabel(parseVolumeTitleReply(call.text));
      if (!title || title === attempted) return; // 空 / 与现值相同：不写，免版式抖动
      if (!isCurrentEpoch(epoch)) return;
      const now = sess.getState().sessions.find((x) => x.id === sessionId);
      if (now?.labelSource !== 'refined' || now.label !== attempted) return;
      sess.getState().renameSession(sessionId, title, 'refined');
      // 落地即落盘（2026-11-26）：旁路调用晚于轮末 autosave，且改名只写 store——
      // 不通知调用方，盘上就永远停在派生名，重启后 labelSource 又已丢失（不再概括）。
      hooks.onLanded?.(title);
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      log.warn('chat', `卷 ${sessionId} 自动概括失败（保留派生名）`, { error: String(error) });
    } finally {
      controller.abort();
    }
  })();
}
