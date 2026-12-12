import type { IResolvedTarget } from './notification';

// ── Notice Board ───────────────────────────────────────
export type NoticeTargetType = 'all' | 'floor' | 'room' | 'individual';

export interface INoticePost {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  authorId: string;
  targetType: NoticeTargetType;
  targetIds: string[];
  /** Server-resolved audience targets (admin responses only). */
  resolvedTargets?: IResolvedTarget[];
  createdAt: string;
  updatedAt: string;
}

export interface INoticePostCreate {
  title: string;
  content: string;
  pinned?: boolean;
  targetType?: NoticeTargetType;
  targetIds?: string[];
}
