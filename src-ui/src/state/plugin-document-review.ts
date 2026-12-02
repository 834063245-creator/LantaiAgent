// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT.

// 改稿单编排（文档通道 · 批 2）——桥面 `doc.save` 与宿主确认面之间的那条线。
//
// 为什么桥回执不等用户：桥调用有超时（窗内 SDK 也有），而用户可能盯着差分看几分钟；
// 所以 `doc.save` **立刻回 `pending-review`**，用户决定后再经事件回推：
//   · 批准 → 宿主写盘 → `doc-saved`；
//   · 退回 / 写盘失败 → `doc-rejected`（带 reason）。
//
// 一窗一笔：同窗已有待审时，新申请直接拒（防用户面前堆两张改稿单互相打架）。
//
// v79 起裁决多一位 `trust`：用户在确认面勾「信任本窗编辑此文件，直到关窗」⇒ 批准后
// 宿主给该窗对该路径发写租约（后续保存直写 + 写前快照）。**租约只能从这里产生**——
// 插件无法自我授权直写（写安全的边界在宿主确认面，不在桥上）。

import { type PendingDocumentReview, useDocumentReviewStore } from './plugin-document-review-store';

/** 用户对一笔改稿单的裁决：是否写入 + 是否授予本窗写租约。 */
export interface DocumentReviewDecision {
  approved: boolean;
  /** 仅 approved=true 时有意义；默认 false（未勾选 = 下次仍过审）。 */
  trust: boolean;
}

interface PendingEntry {
  review: PendingDocumentReview;
  resolve: (decision: DocumentReviewDecision) => void;
}

const entries = new Map<string, PendingEntry>();
let seq = 0;

/** 该窗是否已有待审改稿（防叠单）。 */
export function hasPendingReviewForWindow(windowId: string): boolean {
  for (const e of entries.values()) if (e.review.windowId === windowId) return true;
  return false;
}

/** 提交一笔改稿单：挂进 store（UI 渲染）并返回用户裁决的 Promise。 */
export function requestDocumentReview(review: Omit<PendingDocumentReview, 'reviewId'>): {
  reviewId: string;
  decision: Promise<DocumentReviewDecision>;
} {
  seq += 1;
  const reviewId = `review#${seq}`;
  const full: PendingDocumentReview = { ...review, reviewId };
  const decision = new Promise<DocumentReviewDecision>((resolve) => {
    entries.set(reviewId, { review: full, resolve });
  });
  useDocumentReviewStore.getState().show(full);
  return { reviewId, decision };
}

/** 关窗 / 卸载：该窗的待审单一律作废（不写盘、不留弹窗）——令牌已随窗回收，
 *  再让用户对着一张没有窗的单子点头就是骗人。 */
export function cancelDocumentReviewsForWindow(windowId: string): void {
  for (const [reviewId, entry] of entries) {
    if (entry.review.windowId !== windowId) continue;
    entries.delete(reviewId);
    entry.resolve({ approved: false, trust: false });
  }
  const current = useDocumentReviewStore.getState().review;
  if (current && current.windowId === windowId) useDocumentReviewStore.getState().hide();
}

/** 用户裁决（确认面调用）：批准 = 走落盘（可同时授予写租约）；取消 = 不写盘。 */
export function settleDocumentReview(reviewId: string, approved: boolean, trust = false): void {
  const entry = entries.get(reviewId);
  if (!entry) return;
  entries.delete(reviewId);
  const current = useDocumentReviewStore.getState().review;
  if (current && current.reviewId === reviewId) useDocumentReviewStore.getState().hide();
  entry.resolve({ approved, trust: approved && trust });
}

/** 测试复位（vitest 同 worker 模块态跨用例共享）。 */
export function resetDocumentReviewsForTests(): void {
  for (const e of entries.values()) e.resolve({ approved: false, trust: false });
  entries.clear();
  useDocumentReviewStore.getState().hide();
  seq = 0;
}
