// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT.

// 工作区文件变更信号（v79 · 文卷「树跟着 Agent 变」）——**宿主侧唯一变更源**。
//
// 为什么是一个 store 而不是事件总线：事件总线已归零（`ui/events.ts` 删除，禁复活）；
// 「某处写了文件」是跨层可见的事实，按项目纪律走 zustand。写入口只有一个
// （`rpc-contract.fsCapCall` 的成功分支），消费者只有一个（`plugins/window-bridge.ts`
// 订阅后向窗推送 `tree-changed` / `doc-changed`），所以这里刻意不建订阅 API——store
// 本身就是订阅面，新增消费者请用 `useWorkspaceFsStore.subscribe`，不要另造注册表。
//
// 只报**用户工作区里的**写：`fs_cap` 是插件数据地盘之外的全部文件写口（会话日志走
// 的是 .lantai 下同一条口，窗侧按根围栏过滤，越界天然被挡）。

import { create } from 'zustand';

/** 变更种类：rename 带 `from`（两端目录都要刷新）。 */
export type WorkspaceFsMutationKind = 'write' | 'append' | 'truncate' | 'create' | 'delete' | 'rename';

export interface WorkspaceFsMutation {
  /** 单调递增序号（消费者据此判「这是新的一次」）。 */
  seq: number;
  /** 变更后的绝对路径（delete = 被删的路径；rename = 新路径）。 */
  path: string;
  /** rename 的旧路径。 */
  from?: string;
  kind: WorkspaceFsMutationKind;
  at: number;
}

interface WorkspaceFsState {
  last: WorkspaceFsMutation | null;
  bump: (mutation: { path: string; kind: WorkspaceFsMutationKind; from?: string }) => void;
}

export const useWorkspaceFsStore = create<WorkspaceFsState>((set, get) => ({
  last: null,
  bump: ({ path, kind, from }) =>
    set({
      last: {
        seq: (get().last?.seq ?? 0) + 1,
        path,
        ...(from ? { from } : {}),
        kind,
        at: Date.now(),
      },
    }),
}));

/** 非组件调用点（rpc-contract）用的薄入口。 */
export function bumpWorkspaceFsMutation(mutation: {
  path: string;
  kind: WorkspaceFsMutationKind;
  from?: string;
}): void {
  useWorkspaceFsStore.getState().bump(mutation);
}
