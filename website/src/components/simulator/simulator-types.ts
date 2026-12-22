import type {
  SimBreakdown,
  SimMatchKind,
  SimPresetMatch,
  SimRule,
  SimShortItem,
  SimTopicId,
  SimVideoItem,
  SimWatchVideo,
} from '../../data/site-content';

export type SurfaceTab = 'feed' | 'shorts' | 'watch';

export interface SimLocalizedText {
  title?: string;
  channel?: string;
  category?: string;
  caption?: string;
}

export interface MatchableItem {
  title: string;
  channel: string;
  category?: string;
  captionExcerpt?: string;
  tags: string[];
  topicIds: SimTopicId[];
  presetMatches: Record<string, SimPresetMatch>;
  isSponsored?: boolean;
  isNsfw?: boolean;
}

export interface SimRuleMatch {
  rule: SimRule;
  score: number;
  kind: SimMatchKind;
  breakdown: SimBreakdown;
  reasonDetailKey?: string;
}

export interface EvaluatedVideo {
  video: SimVideoItem;
  highlightMatch: SimRuleMatch | null;
  hideMatch: SimRuleMatch | null;
  hasConflict: boolean;
  isHighlighted: boolean;
  isMasked: boolean;
  activeBreakdown: SimBreakdown;
}

export interface EvaluatedShort {
  short: SimShortItem;
  reelIndex: number;
  highlightMatch: SimRuleMatch | null;
  hideMatch: SimRuleMatch | null;
  hasConflict: boolean;
  isHighlighted: boolean;
  isMasked: boolean;
}

export interface EvaluatedWatch {
  video: SimWatchVideo;
  highlightMatch: SimRuleMatch | null;
  matchingHideMatches: SimRuleMatch[];
  hideMatch: SimRuleMatch | null;
  hasConflict: boolean;
  isHighlighted: boolean;
  isMasked: boolean;
}
