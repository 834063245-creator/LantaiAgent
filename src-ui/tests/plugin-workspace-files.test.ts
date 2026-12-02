// @vitest-environment happy-dom

// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT.

// 工作区文件面 v79——「树跟着 Agent 变」+ 非文本出口：
//   · `ws.stat` 只回 size/mtime/rev（不读正文），rev = size:mtime；
//   · `ws.asset` 把图片/PDF 读成 data URL（8 MiB 闸）；
//   · `ws.openExternal` / `doc.openExternal` 交系统默认程序（此前只弹提示）；
//   · `tree-changed` 推给根内变更、`doc-changed` 只推给**持有该文件令牌**的窗。

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bindBridgeWindow,
  resetWindowBridgeForTests,
  WINDOW_BRIDGE_PROTOCOL,
  type WindowBridgeDeps,
} from '../src/plugins/window-bridge';
import { resetDocumentReviewsForTests } from '../src/state/plugin-document-review';
import {
  issueDocumentGrant,
  issueWorkspaceGrant,
  resetDocumentGrantsForTests,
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

function lastResult(cw: FakeWindow): Record<string, unknown> {
  const calls = cw.postMessage.mock.calls as unknown[][];
  return calls[calls.length - 1][0] as Record<string, unknown>;
}

function events(cw: FakeWindow): string[] {
  return (cw.postMessage.mock.calls as unknown[][])
    .map((c) =>
      (c[0] as { op?: string; event?: string }).op === 'event' ? String((c[0] as { event?: string }).event) : '',
    )
    .filter((name) => name !== '');
}

function makeDeps() {
  const readWorkspaceAsset = vi.fn(async () => 'aGVsbG8=');
  const statFile = vi.fn(async (_path: string) => ({ size: 12, isDir: false, mtime: 1_700_000_000_000 }));
  const openWithSystem = vi.fn(async (path: string) => path);
  const deps: WindowBridgeDeps = {
    fs: {
      list: vi.fn(async () => ({ entries: [] })),
      read: vi.fn(async () => 'x'),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
    notify: vi.fn(),
    readDocument: vi.fn(async () => 'a\n'),
    writeDocument: vi.fn(async () => undefined),
    readWorkspaceFile: vi.fn(async (path: string) => `TEXT:${path}`),
    readWorkspaceAsset,
    statFile,
    openWithSystem,
  };
  return { deps, readWorkspaceAsset, statFile, openWithSystem };
}

beforeEach(() => {
  resetWindowBridgeForTests();
  resetDocumentGrantsForTests();
  resetDocumentReviewsForTests();
});

describe('工作区文件面（v79）', () => {
  it('ws.stat：回 size/mtime/rev，不读正文', async () => {
    const cw = fakeContentWindow();
    const { deps, statFile } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    call(cw, 1, 'ws.stat', { rootToken: root.rootToken, relPath: 'docs/a.md' });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(1));
    expect(lastResult(cw).ok).toBe(true);
    expect(statFile).toHaveBeenCalledWith('/work/docs/a.md');
    expect(lastResult(cw).result).toEqual({
      relPath: 'docs/a.md',
      size: 12,
      isDir: false,
      mtime: 1_700_000_000_000,
      rev: '12:1700000000000',
    });
  });

  it('ws.stat：根外/回溯仍拒（与 ws.read 同一套围栏）', async () => {
    const cw = fakeContentWindow();
    const { deps, statFile } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    call(cw, 1, 'ws.stat', { rootToken: root.rootToken, relPath: '../secret' });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(1));
    expect(lastResult(cw).ok).toBe(false);
    expect(statFile).not.toHaveBeenCalled();
  });

  it('ws.asset：图片读成 data URL（MIME 按扩展名）', async () => {
    const cw = fakeContentWindow();
    const { deps, readWorkspaceAsset } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    call(cw, 1, 'ws.asset', { rootToken: root.rootToken, relPath: 'img/p.png' });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(1));
    expect(lastResult(cw).ok).toBe(true);
    expect(readWorkspaceAsset).toHaveBeenCalledWith('/work/img/p.png');
    expect((lastResult(cw).result as { dataUrl: string }).dataUrl).toBe('data:image/png;base64,aGVsbG8=');
  });

  it('ws.openExternal / doc.openExternal：交系统默认程序，路径由宿主解析', async () => {
    const cw = fakeContentWindow();
    const { deps, openWithSystem } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    call(cw, 1, 'ws.openExternal', { rootToken: root.rootToken, relPath: 'deck/slides.pptx' });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(1));
    expect(openWithSystem).toHaveBeenCalledWith('/work/deck/slides.pptx');

    const doc = issueDocumentGrant('acme/md#1', 'acme/md', '/elsewhere/notes.md');
    call(cw, 2, 'doc.openExternal', { docToken: doc.docToken });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(2));
    expect(openWithSystem).toHaveBeenLastCalledWith('/elsewhere/notes.md');
  });

  it('ws.openExternal 拒绝可执行/脚本：只读根不能变成拉起任意程序的通道', async () => {
    const cw = fakeContentWindow();
    const { deps, openWithSystem } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    call(cw, 1, 'ws.openExternal', { rootToken: root.rootToken, relPath: 'target/release/evil.exe' });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(1));
    expect(lastResult(cw).ok).toBe(false);
    expect(String(lastResult(cw).error)).toContain('可执行');
    expect(openWithSystem).not.toHaveBeenCalled();
  });

  it('未声明 app.workspace ⇒ ws.stat / ws.asset / ws.openExternal 具名拒绝', async () => {
    const cw = fakeContentWindow();
    const { deps, statFile, readWorkspaceAsset, openWithSystem } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, { documents: true });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    call(cw, 1, 'ws.stat', { rootToken: root.rootToken, relPath: 'a.md' });
    call(cw, 2, 'ws.asset', { rootToken: root.rootToken, relPath: 'a.png' });
    call(cw, 3, 'ws.openExternal', { rootToken: root.rootToken, relPath: 'a.pdf' });
    await vi.waitFor(() => expect(cw.postMessage).toHaveBeenCalledTimes(3));
    for (const posted of cw.postMessage.mock.calls) {
      expect((posted[0] as { ok: boolean }).ok).toBe(false);
      expect(String((posted[0] as { error?: string }).error)).toContain('app.workspace');
    }
    expect(statFile).not.toHaveBeenCalled();
    expect(readWorkspaceAsset).not.toHaveBeenCalled();
    expect(openWithSystem).not.toHaveBeenCalled();
  });

  it('变更事件：根内写推 tree-changed；持令牌的文件再推 doc-changed；根外不推', async () => {
    const cw = fakeContentWindow();
    const { deps } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    const root = issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    issueDocumentGrant('acme/md#1', 'acme/md', '/work/docs/a.md', { rootToken: root.rootToken });

    bumpWorkspaceFsMutation({ path: '/work/docs/a.md', kind: 'write' });
    await vi.waitFor(() => expect(events(cw)).toContain('doc-changed'));
    expect(events(cw)).toContain('tree-changed');
    const treeEvent = (cw.postMessage.mock.calls as unknown[][])
      .map((c) => c[0] as { event?: string; relPath?: string; kind?: string })
      .find((payload) => payload.event === 'tree-changed');
    expect(treeEvent?.relPath).toBe('docs/a.md');
    expect(treeEvent?.kind).toBe('write');

    const before = cw.postMessage.mock.calls.length;
    bumpWorkspaceFsMutation({ path: 'D:/elsewhere/x.md', kind: 'write' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cw.postMessage.mock.calls.length).toBe(before);
  });

  it('rename 两端都推 tree-changed（旧路径那棵树也少一片叶子）', async () => {
    const cw = fakeContentWindow();
    const { deps } = makeDeps();
    bindBridgeWindow(cw as unknown as Window, 'acme/md', 'acme/md#1', deps, {
      documents: true,
      workspace: true,
    });
    issueWorkspaceGrant('acme/md#1', 'acme/md', '/work');
    bumpWorkspaceFsMutation({ path: '/work/docs/b.md', from: '/work/docs/a.md', kind: 'rename' });
    await vi.waitFor(() => expect(events(cw).filter((e) => e === 'tree-changed').length).toBe(2));
    const rels = (cw.postMessage.mock.calls as unknown[][])
      .map((c) => c[0] as { event?: string; relPath?: string })
      .filter((payload) => payload.event === 'tree-changed')
      .map((payload) => payload.relPath);
    expect(rels).toEqual(expect.arrayContaining(['docs/b.md', 'docs/a.md']));
  });
});
