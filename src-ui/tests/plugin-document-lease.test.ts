// @vitest-environment happy-dom

// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT.

// 写租约（v79）——「改稿不再排队」的行为面：
//   · 首次保存仍出改稿单；勾「信任本窗」并写入后，第二次保存**直写**（不再出单）；
//   · 直写前落一份快照（内容 = 磁盘原稿）；快照失败不挡保存，但回执里必须看得见；
//   · 不勾信任 ⇒ 每次都出单（旧行为逐字不变）；
//   · 租约不豁免 baseRev 冲突（磁盘被别人改过仍是 conflict，不静默覆盖）；
//   · 关窗回收租约（同 id 新窗不继承）。

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bindBridgeWindow,
  resetWindowBridgeForTests,
  WINDOW_BRIDGE_PROTOCOL,
  type WindowBridgeDeps,
} from '../src/plugins/window-bridge';
import { resetDocumentReviewsForTests, settleDocumentReview } from '../src/state/plugin-document-review';
import {
  grantDocumentLease,
  hasDocumentLease,
  issueDocumentGrant,
  issueWorkspaceGrant,
  resetDocumentGrantsForTests,
  revokeDocumentGrantsForWindow,
} from '../src/state/plugin-document-store';
import { bumpWorkspaceFsMutation } from '../src/state/workspace-fs-store';

interface FakeWindow {
  postMessage: ReturnType<typeof vi.fn>;
}

function fakeContentWindow(): FakeWindow {
  return { postMessage: vi.fn() };
}

function call(cw: FakeWindow, reqId: number, method: string, params: unknown): void {
  window.dispatchEvent(
    new MessageEvent('message', {
      source: cw as unknown as Window,
      data: { protocol: WINDOW_BRIDGE_PROTOCOL, op: 'call', reqId, method, params },
    }),
  );
}

function resultPayloads(cw: FakeWindow): Array<Record<string, unknown>> {
  return (cw.postMessage.mock.calls as unknown[][])
    .map((c) => c[0] as Record<string, unknown>)
    .filter((payload) => payload.op === 'result');
}

function lastResult(cw: FakeWindow): Record<string, unknown> {
  const results = resultPayloads(cw);
  return results[results.length - 1];
}

function makeDeps(before: string, snapshotError?: Error) {
  // 磁盘正文随写入前进：第二次保存读到的必须是第一次写进去的那份（快照内容据此可验）。
  let current = before;
  const writeDocument = vi.fn(async (_path: string, content: string) => {
    current = content;
  });
  const writeSnapshot = vi.fn(async (_path: string, _content: string) => {
    if (snapshotError) throw snapshotError;
  });
  const deps: WindowBridgeDeps = {
    fs: {
      list: vi.fn(async () => ({ entries: [] })),
      read: vi.fn(async () => 'x'),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
    notify: vi.fn(),
    readDocument: vi.fn(async () => current),
    writeDocument,
    writeSnapshot,
  };
  return { deps, writeDocument, writeSnapshot };
}

beforeEach(() => {
  resetWindowBridgeForTests();
  resetDocumentGrantsForTests();
  resetDocumentReviewsForTests();
});

describe('写租约（v79）：勾了信任就不再排队', () => {
  it('首次出单 + 勾信任 → 直写；第二次保存直接 saved（写一次、快照一次、不再出单）', async () => {
    const cw = fakeContentWindow();
    const { deps, writeDocument, writeSnapshot } = makeDeps('原稿\n');
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    const grant = issueDocumentGrant('acme/md#1', 'acme/md', '/work/docs/a.md', { rootToken: root.rootToken });

    call(cw, 1, 'doc.save', { docToken: grant.docToken, content: '第一改\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(1));
    const first = lastResult(cw).result as { status: string; reviewId: string };
    expect(first.status).toBe('pending-review');
    expect(writeDocument).not.toHaveBeenCalled();

    settleDocumentReview(first.reviewId, true, true);
    await vi.waitFor(() => expect(writeDocument).toHaveBeenCalledTimes(1));
    expect(hasDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md')).toBe(true);

    call(cw, 2, 'doc.save', { docToken: grant.docToken, content: '第二改\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(2));
    const second = lastResult(cw).result as { status: string; leased?: boolean };
    expect(second.status).toBe('saved');
    expect(second.leased).toBe(true);
    expect(writeDocument).toHaveBeenCalledTimes(2);
    // 快照内容 = 写之前磁盘上的那一份（不是新正文）。
    expect(writeSnapshot).toHaveBeenCalledWith(expect.stringContaining('.lantai/doc-history/'), '第一改\n');
    // 直写路径也要回 doc-saved（窗据此更新基线，不必等下次聚焦）。
    expect(cw.postMessage.mock.calls.some((c) => (c[0] as { event?: string }).event === 'doc-saved')).toBe(true);
  });

  it('不勾信任 ⇒ 第二次仍是 pending-review（旧行为不变）', async () => {
    const cw = fakeContentWindow();
    const { deps, writeDocument } = makeDeps('原稿\n');
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const grant = issueDocumentGrant('acme/md#1', 'acme/md', '/work/docs/a.md');

    call(cw, 1, 'doc.save', { docToken: grant.docToken, content: '第一改\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(1));
    const first = lastResult(cw).result as { reviewId: string };
    settleDocumentReview(first.reviewId, true, false);
    await vi.waitFor(() => expect(writeDocument).toHaveBeenCalledTimes(1));

    call(cw, 2, 'doc.save', { docToken: grant.docToken, content: '第二改\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(2));
    expect((lastResult(cw).result as { status: string }).status).toBe('pending-review');
    expect(hasDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md')).toBe(false);
  });

  it('租约不豁免 baseRev：磁盘被外部改过仍是 conflict，写盘零次', async () => {
    const cw = fakeContentWindow();
    const { deps, writeDocument } = makeDeps('原稿\n');
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const grant = issueDocumentGrant('acme/md#1', 'acme/md', '/work/docs/a.md');
    grantDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md');

    call(cw, 1, 'doc.save', { docToken: grant.docToken, content: '我的改稿\n', baseRev: 'stale' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(1));
    expect((lastResult(cw).result as { status: string }).status).toBe('conflict');
    expect(writeDocument).not.toHaveBeenCalled();
  });

  it('快照失败不挡保存，但回执带 snapshot.ok=false 与原因', async () => {
    const cw = fakeContentWindow();
    const { deps, writeDocument } = makeDeps('原稿\n', new Error('磁盘只读'));
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    const grant = issueDocumentGrant('acme/md#1', 'acme/md', '/work/docs/a.md', { rootToken: root.rootToken });
    grantDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md');

    call(cw, 1, 'doc.save', { docToken: grant.docToken, content: '改稿\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(1));
    const result = lastResult(cw).result as { status: string; snapshot: { ok: boolean; error?: string } };
    expect(result.status).toBe('saved');
    expect(result.snapshot.ok).toBe(false);
    expect(result.snapshot.error).toContain('磁盘只读');
    expect(writeDocument).toHaveBeenCalledTimes(1);
  });

  it('自己的直写不回声成 doc-changed（宿主只回 doc-saved）', async () => {
    const cw = fakeContentWindow();
    const { deps, writeDocument } = makeDeps('原稿\n');
    // 写盘 = 真写：模拟 fs_cap 成功后 bump 变更信号（宿主行为）。
    writeDocument.mockImplementation(async (path: string) => {
      bumpWorkspaceFsMutation({ path, kind: 'write' });
    });
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    const grant = issueDocumentGrant('acme/md#1', 'acme/md', '/work/docs/a.md', { rootToken: root.rootToken });
    grantDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md');

    call(cw, 1, 'doc.save', { docToken: grant.docToken, content: '改稿\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const events = (cw.postMessage.mock.calls as unknown[][])
      .map((c) => c[0] as { op?: string; event?: string })
      .filter((payload) => payload.op === 'event')
      .map((payload) => payload.event);
    expect(events).toContain('doc-saved');
    expect(events).not.toContain('doc-changed');
  });

  it('没有工作区根 ⇒ 确认面不加「信任」（settle 带了 trust 也不授租约）', async () => {
    const cw = fakeContentWindow();
    const { deps, writeDocument } = makeDeps('原稿\n');
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const grant = issueDocumentGrant('acme/md#1', 'acme/md', '/elsewhere/notes.md');

    call(cw, 1, 'doc.save', { docToken: grant.docToken, content: '改稿\n' });
    await vi.waitFor(() => expect(resultPayloads(cw)).toHaveLength(1));
    const first = lastResult(cw).result as { reviewId: string };
    settleDocumentReview(first.reviewId, true, true);
    await vi.waitFor(() => expect(writeDocument).toHaveBeenCalledTimes(1));
    expect(hasDocumentLease('acme/md#1', 'acme/md', '/elsewhere/notes.md')).toBe(false);
  });

  it('关窗回收租约：再开同 id 窗不继承直写权限', () => {
    grantDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md');
    expect(hasDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md')).toBe(true);
    revokeDocumentGrantsForWindow('acme/md#1');
    expect(hasDocumentLease('acme/md#1', 'acme/md', '/work/docs/a.md')).toBe(false);
  });
});
