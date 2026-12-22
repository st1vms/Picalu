import React, { useMemo, useState } from 'react';
import {
  INITIAL_SIM_RULES,
  SIM_FEED_VIDEOS,
  SIM_SHORTS_ITEMS,
  SIM_WATCH_VIDEOS,
  type SimRule,
} from '../data/site-content';
import { useWebsiteI18n } from '../useWebsiteI18n';
import {
  SIM_THRESHOLD,
  findAllMatches,
  findBestMatch,
  formatSimScore,
} from './simulator/simulator-scoring';
import type {
  EvaluatedShort,
  EvaluatedVideo,
  EvaluatedWatch,
  SurfaceTab,
} from './simulator/simulator-types';
import { SimulatorFeedView } from './simulator/SimulatorFeedView';
import { SimulatorRuleControls } from './simulator/SimulatorRuleControls';
import { SimulatorShortsView } from './simulator/SimulatorShortsView';
import { SimulatorWatchView } from './simulator/SimulatorWatchView';

export function InteractiveSimulator(): React.JSX.Element {
  const { t } = useWebsiteI18n();
  const [surface, setSurface] = useState<SurfaceTab>('feed');

  const getRuleLabel = (rule: SimRule) =>
    rule.custom ? rule.label : t(`sim.rule.${rule.id}.label`);
  const getRuleNote = (rule: SimRule) =>
    rule.builtinNote ? t(`sim.rule.${rule.id}.note`) : undefined;
  const [rules, setRules] = useState<SimRule[]>(INITIAL_SIM_RULES);
  const [customText, setCustomText] = useState('');
  const [customMode, setCustomMode] = useState<'hide' | 'highlight'>('hide');

  // Home feed state
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [openBreakdownId, setOpenBreakdownId] = useState<string | null>(null);

  // Desktop Shorts slider + Queue Drawer state
  const [activeShortIndex, setActiveShortIndex] = useState(0);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(true);
  const [revealedShortIds, setRevealedShortIds] = useState<string[]>([]);

  // Desktop Watch Monitor + Up Next state
  const [activeWatchId, setActiveWatchId] = useState<string>(SIM_WATCH_VIDEOS[0].id);
  const [dismissedWatchRules, setDismissedWatchRules] = useState<Record<string, string[]>>({});
  const [revealedUpNextIds, setRevealedUpNextIds] = useState<string[]>([]);

  const toggleRule = (id: string) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  const removeCustomRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddCustomRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customText.trim();
    if (!cleaned) return;
    const tokens = cleaned
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const newRule: SimRule = {
      id: `custom-${Date.now()}`,
      label: cleaned,
      mode: customMode,
      keywords: tokens.length > 0 ? tokens : [cleaned],
      active: true,
      custom: true,
    };
    setRules((prev) => [...prev, newRule]);
    setCustomText('');
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleShortReveal = (id: string) => {
    setRevealedShortIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleUpNextReveal = (id: string) => {
    setRevealedUpNextIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeHighlightRules = useMemo(
    () => rules.filter((r) => r.active && r.mode === 'highlight'),
    [rules]
  );
  const activeFilterRules = useMemo(
    () => rules.filter((r) => r.active && (r.mode === 'hide' || r.mode === 'builtin')),
    [rules]
  );

  // 1. Evaluate Home Feed
  const evaluatedVideos = useMemo<EvaluatedVideo[]>(() => {
    return SIM_FEED_VIDEOS.map((video) => {
      const localized = {
        title: t(`sim.feed.${video.id}.title`),
        category: t(`sim.feed.${video.id}.category`),
      };
      const highlightMatch = findBestMatch(video, activeHighlightRules, localized);
      const hideMatch = findBestMatch(video, activeFilterRules, localized);
      const hasConflict = Boolean(highlightMatch && hideMatch);
      const isMasked = Boolean(hideMatch);
      const isHighlighted = Boolean(highlightMatch && !hideMatch);
      const activeBreakdown =
        hideMatch?.breakdown ?? highlightMatch?.breakdown ?? video.baseBreakdown;
      return {
        video,
        highlightMatch,
        hideMatch,
        hasConflict,
        isHighlighted,
        isMasked,
        activeBreakdown,
      };
    });
  }, [activeHighlightRules, activeFilterRules, t]);

  const highlightedShelfItems = evaluatedVideos.filter((item) => item.isHighlighted);
  const mainFeedItems = evaluatedVideos.filter((item) => !item.isHighlighted);
  const maskedCount = evaluatedVideos.filter((item) => item.isMasked).length;
  const conflictCount = evaluatedVideos.filter((item) => item.hasConflict).length;

  // 2. Evaluate Desktop Shorts Timeline & Queue
  const evaluatedShorts = useMemo<EvaluatedShort[]>(() => {
    return SIM_SHORTS_ITEMS.map((short, reelIndex) => {
      const localized = {
        title: t(`sim.short.${short.id}.title`),
        channel: short.isSponsored ? t(`sim.short.${short.id}.channel`) : undefined,
      };
      const highlightMatch = findBestMatch(short, activeHighlightRules, localized);
      const hideMatch = findBestMatch(short, activeFilterRules, localized);
      const hasConflict = Boolean(highlightMatch && hideMatch);
      const isMasked = Boolean(hideMatch);
      const isHighlighted = Boolean(highlightMatch && !hideMatch);
      return {
        short,
        reelIndex,
        highlightMatch,
        hideMatch,
        hasConflict,
        isHighlighted,
        isMasked,
      };
    });
  }, [activeHighlightRules, activeFilterRules, t]);

  const queuedShorts = useMemo(
    () => evaluatedShorts.filter((s) => s.isHighlighted),
    [evaluatedShorts]
  );

  // 3. Evaluate Watch Video & Up Next
  const evaluatedWatchVideos = useMemo<EvaluatedWatch[]>(() => {
    return SIM_WATCH_VIDEOS.map((video) => {
      const localized = {
        title: t(`sim.watch.${video.id}.title`),
        caption: t(`sim.watch.${video.id}.caption`),
      };
      const highlightMatch = findBestMatch(video, activeHighlightRules, localized);
      const matchingHideMatches = findAllMatches(video, activeFilterRules, localized);
      const hideMatch = matchingHideMatches[0] ?? null;
      const hasConflict = Boolean(highlightMatch && hideMatch);
      const isMasked = Boolean(hideMatch);
      const isHighlighted = Boolean(highlightMatch && !hideMatch);
      return {
        video,
        highlightMatch,
        matchingHideMatches,
        hideMatch,
        hasConflict,
        isHighlighted,
        isMasked,
      };
    });
  }, [activeHighlightRules, activeFilterRules, t]);

  const activeWatchItem =
    evaluatedWatchVideos.find((w) => w.video.id === activeWatchId) ?? evaluatedWatchVideos[0];
  const dismissedForActiveWatch = dismissedWatchRules[activeWatchItem.video.id] ?? [];
  const activeWatchBlockMatch =
    activeWatchItem.matchingHideMatches.find((m) => !dismissedForActiveWatch.includes(m.rule.id)) ??
    null;
  const dismissedWatchBlockMatch = !activeWatchBlockMatch
    ? (activeWatchItem.matchingHideMatches.find((m) =>
        dismissedForActiveWatch.includes(m.rule.id)
      ) ?? null)
    : null;

  const upNextOthers = evaluatedWatchVideos.filter((w) => w.video.id !== activeWatchItem.video.id);
  const upNextHighlighted = upNextOthers.filter((w) => w.isHighlighted);
  const upNextRegular = upNextOthers.filter((w) => !w.isHighlighted);

  const hasAnyOverride =
    revealedIds.length > 0 ||
    revealedShortIds.length > 0 ||
    revealedUpNextIds.length > 0 ||
    Object.values(dismissedWatchRules).some((list) => list.length > 0);

  const resetAllOverrides = () => {
    setRevealedIds([]);
    setRevealedShortIds([]);
    setRevealedUpNextIds([]);
    setDismissedWatchRules({});
  };

  const dismissWatchRule = (videoId: string, ruleId: string) => {
    setDismissedWatchRules((prev) => {
      const current = prev[videoId] ?? [];
      if (current.includes(ruleId)) return prev;
      return { ...prev, [videoId]: [...current, ruleId] };
    });
  };

  const restoreWatchGuard = (videoId: string) => {
    setDismissedWatchRules((prev) => {
      const next = { ...prev };
      delete next[videoId];
      return next;
    });
  };

  return (
    <section className="section" id="demo">
      <div className="container">
        <div className="section-header">
          <span className="eyebrow">
            <span className="eyebrow-dot" aria-hidden="true" />
            <span className="eyebrow-text">{t('sim.eyebrow')}</span>
          </span>
          <h2 className="section-title">{t('sim.title')}</h2>
          <p className="section-subtitle">
            {t('sim.subtitlePre')} <code>sourdough</code> {t('sim.subtitleOr')} <code>jwst</code>
            {t('sim.subtitlePost')}
          </p>
        </div>

        <div className="sim-shell">
          <div className="sim-topbar">
            <div className="tablist" role="tablist" aria-label={t('sim.tabsAria')}>
              <button
                type="button"
                role="tab"
                aria-selected={surface === 'feed'}
                className="tab-btn"
                onClick={() => setSurface('feed')}
              >
                {t('sim.tabFeed')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={surface === 'shorts'}
                className="tab-btn"
                onClick={() => setSurface('shorts')}
              >
                {t('sim.tabShorts')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={surface === 'watch'}
                className="tab-btn"
                onClick={() => setSurface('watch')}
              >
                {t('sim.tabWatch')}
              </button>
            </div>

            <div className="sim-stats-strip">
              <span className="pill pill-accent">
                {t('sim.statHighlighted', { count: highlightedShelfItems.length })}
              </span>
              <span className="pill pill-hide">{t('sim.statMasked', { count: maskedCount })}</span>
              <span className="pill pill-warn">
                {t('sim.statConflict', { count: conflictCount })}
              </span>
              {hasAnyOverride && (
                <button type="button" className="reveal-btn" onClick={resetAllOverrides}>
                  {t('sim.hideAllRevealed')}
                </button>
              )}
            </div>
          </div>

          <SimulatorRuleControls
            rules={rules}
            customText={customText}
            customMode={customMode}
            getRuleLabel={getRuleLabel}
            getRuleNote={getRuleNote}
            onToggleRule={toggleRule}
            onRemoveCustomRule={removeCustomRule}
            onCustomTextChange={setCustomText}
            onCustomModeChange={setCustomMode}
            onAddCustomRule={handleAddCustomRule}
          />

          <div className="sim-meta-strip">
            <span className="pill pill-accent">
              {t('sim.thresholdPill', { threshold: formatSimScore(SIM_THRESHOLD) })}
            </span>
            <p className="sim-mock-note">{t('sim.mockDisclaimer')}</p>
          </div>

          {surface === 'feed' && (
            <SimulatorFeedView
              highlightedShelfItems={highlightedShelfItems}
              mainFeedItems={mainFeedItems}
              revealedIds={revealedIds}
              openBreakdownId={openBreakdownId}
              getRuleLabel={getRuleLabel}
              onToggleReveal={toggleReveal}
              onToggleBreakdown={setOpenBreakdownId}
            />
          )}

          {surface === 'shorts' && (
            <SimulatorShortsView
              evaluatedShorts={evaluatedShorts}
              queuedShorts={queuedShorts}
              activeShortIndex={activeShortIndex}
              queueDrawerOpen={queueDrawerOpen}
              revealedShortIds={revealedShortIds}
              getRuleLabel={getRuleLabel}
              onSetActiveShortIndex={setActiveShortIndex}
              onSetQueueDrawerOpen={setQueueDrawerOpen}
              onToggleShortReveal={toggleShortReveal}
            />
          )}

          {surface === 'watch' && (
            <SimulatorWatchView
              activeWatchItem={activeWatchItem}
              activeWatchBlockMatch={activeWatchBlockMatch}
              dismissedWatchBlockMatch={dismissedWatchBlockMatch}
              upNextHighlighted={upNextHighlighted}
              upNextRegular={upNextRegular}
              revealedUpNextIds={revealedUpNextIds}
              getRuleLabel={getRuleLabel}
              onSelectWatchVideo={setActiveWatchId}
              onDismissWatchRule={dismissWatchRule}
              onRestoreWatchGuard={restoreWatchGuard}
              onToggleUpNextReveal={toggleUpNextReveal}
            />
          )}
        </div>
      </div>
    </section>
  );
}
