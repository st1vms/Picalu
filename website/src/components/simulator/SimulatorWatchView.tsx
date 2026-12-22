import React from 'react';
import type { SimRule } from '../../data/site-content';
import { useWebsiteI18n } from '../../useWebsiteI18n';
import { PlayIcon, SparklesIcon } from '../Icons';
import { formatSimScore, getModalityLabelKey } from './simulator-scoring';
import type { EvaluatedWatch, SimRuleMatch } from './simulator-types';

interface SimulatorWatchViewProps {
  activeWatchItem: EvaluatedWatch;
  activeWatchBlockMatch: SimRuleMatch | null;
  dismissedWatchBlockMatch: SimRuleMatch | null;
  upNextHighlighted: EvaluatedWatch[];
  upNextRegular: EvaluatedWatch[];
  revealedUpNextIds: string[];
  getRuleLabel: (rule: SimRule) => string;
  onSelectWatchVideo: (id: string) => void;
  onDismissWatchRule: (videoId: string, ruleId: string) => void;
  onRestoreWatchGuard: (videoId: string) => void;
  onToggleUpNextReveal: (id: string) => void;
}

export function SimulatorWatchView({
  activeWatchItem,
  activeWatchBlockMatch,
  dismissedWatchBlockMatch,
  upNextHighlighted,
  upNextRegular,
  revealedUpNextIds,
  getRuleLabel,
  onSelectWatchVideo,
  onDismissWatchRule,
  onRestoreWatchGuard,
  onToggleUpNextReveal,
}: SimulatorWatchViewProps): React.JSX.Element {
  const { t } = useWebsiteI18n();

  const renderUpNextItem = (item: EvaluatedWatch, inShelf: boolean) => {
    const { video, highlightMatch, hideMatch } = item;
    const revealed = revealedUpNextIds.includes(video.id);
    const showMask = item.isMasked && !revealed;

    return (
      <div
        key={`${inShelf ? 'shelf' : 'upnext'}-${video.id}`}
        className={`yt-upnext-card${item.isHighlighted ? ' is-highlighted' : ''}${showMask ? ' is-masked' : ''}${item.isMasked && revealed ? ' is-revealed-blocked' : ''}`}
      >
        {showMask && hideMatch ? (
          <div className="yt-upnext-mask">
            <div className="yt-upnext-mask-text">
              <strong>{t('sim.hiddenPrefix', { label: getRuleLabel(hideMatch.rule) })}</strong>
              <span>
                {t(getModalityLabelKey(hideMatch.kind))} · {formatSimScore(hideMatch.score)}
              </span>
            </div>
            <button
              type="button"
              className="reveal-btn"
              onClick={() => onToggleUpNextReveal(video.id)}
            >
              {t('hero.revealAnyway')}
            </button>
          </div>
        ) : (
          <div className="yt-upnext-row">
            <button
              type="button"
              className="yt-upnext-select"
              onClick={() => onSelectWatchVideo(video.id)}
            >
              <span className={`yt-upnext-thumb accent-${video.thumbGradient}`}>
                <PlayIcon size={14} />
                <span className="yt-upnext-dur">{video.duration}</span>
              </span>
              <span className="yt-upnext-info">
                <span className="yt-upnext-title">{t(`sim.watch.${video.id}.title`)}</span>
                <span className="yt-upnext-meta">
                  {video.channel} · {t(`sim.watch.${video.id}.views`)}
                </span>
                <span className="yt-upnext-badges">
                  {item.isHighlighted && highlightMatch && (
                    <span className="pill pill-accent">
                      {formatSimScore(highlightMatch.score)} ·{' '}
                      {getRuleLabel(highlightMatch.rule)}
                    </span>
                  )}
                  {item.isMasked && revealed && hideMatch && (
                    <span className="pill pill-hide">
                      {t('sim.revealedLabel', { label: getRuleLabel(hideMatch.rule) })}
                    </span>
                  )}
                </span>
              </span>
            </button>
            {item.isMasked && revealed && (
              <button
                type="button"
                className="reveal-btn"
                onClick={() => onToggleUpNextReveal(video.id)}
              >
                {t('hero.hideAgain')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div role="tabpanel" aria-label={t('sim.watchTabPanelAria')} className="yt-watch-desktop">
      <div className="yt-watch-primary">
        <div className="yt-watch-player-shell">
          <div
            className={`yt-watch-video-canvas accent-${activeWatchItem.video.thumbGradient}${activeWatchBlockMatch ? ' is-blurred' : ''}`}
          >
            <div className="yt-watch-canvas-top">
              <span className="pill pill-accent">{t('sim.watchMonitorPill')}</span>
              <span className="pill pill-success">{t('sim.watchFpsPill')}</span>
            </div>

            <div className="yt-watch-caption-strip">
              <span>{t(`sim.watch.${activeWatchItem.video.id}.caption`)}</span>
            </div>

            <div className="yt-watch-controls-bar">
              <div className="yt-watch-scrubber" aria-hidden="true">
                <div className="yt-watch-scrubber-fill" />
              </div>
              <div className="yt-watch-controls-row">
                <span>
                  {activeWatchBlockMatch ? t('sim.watchPaused') : t('sim.watchPlaying')} · 04:12 /{' '}
                  {activeWatchItem.video.duration}
                </span>
                <span>{t('sim.watchCcPill')}</span>
              </div>
            </div>
          </div>

          {activeWatchBlockMatch && (
            <div className="yt-watch-overlay">
              <div className="yt-watch-dialog">
                <span className="pill pill-hide">{t('sim.watchBadge')}</span>
                <h3 className="yt-watch-dialog-title">
                  {t('sim.watchPausedBy', {
                    label: getRuleLabel(activeWatchBlockMatch.rule),
                  })}
                </h3>
                <span className="pill pill-hide">
                  {formatSimScore(activeWatchBlockMatch.score)} ·{' '}
                  {getRuleLabel(activeWatchBlockMatch.rule)}
                </span>
                <p className="yt-watch-dialog-reason">
                  {t('sim.watchScoreReason', {
                    modality: t(getModalityLabelKey(activeWatchBlockMatch.kind)),
                    score: formatSimScore(activeWatchBlockMatch.score),
                  })}
                </p>
                <div className="yt-watch-dialog-excerpt">
                  {t(`sim.watch.${activeWatchItem.video.id}.caption`)}
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    onDismissWatchRule(
                      activeWatchItem.video.id,
                      activeWatchBlockMatch.rule.id
                    )
                  }
                >
                  {t('sim.watchContinue')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="yt-watch-meta-bar">
          <h3 className="sim-card-title" style={{ fontSize: '1.08rem' }}>
            {t(`sim.watch.${activeWatchItem.video.id}.title`)}
          </h3>
          <div className="yt-watch-status-row">
            <span className="sim-card-channel">
              {activeWatchItem.video.channel} ·{' '}
              {t(`sim.watch.${activeWatchItem.video.id}.views`)}
            </span>

            <div className="mini-badge-row" style={{ marginTop: 0 }}>
              {activeWatchBlockMatch ? (
                <span className="pill pill-hide">
                  {t('sim.watchPausedBy', {
                    label: getRuleLabel(activeWatchBlockMatch.rule),
                  })}
                </span>
              ) : dismissedWatchBlockMatch ? (
                <>
                  <span className="pill pill-warn">
                    {t('sim.watchDismissed', {
                      label: getRuleLabel(dismissedWatchBlockMatch.rule),
                    })}
                  </span>
                  <button
                    type="button"
                    className="reveal-btn"
                    onClick={() => onRestoreWatchGuard(activeWatchItem.video.id)}
                  >
                    {t('sim.watchReenable')}
                  </button>
                </>
              ) : activeWatchItem.highlightMatch ? (
                <span className="pill pill-accent">
                  {t('sim.watchHighlighted', {
                    label: getRuleLabel(activeWatchItem.highlightMatch.rule),
                  })}{' '}
                  · {formatSimScore(activeWatchItem.highlightMatch.score)}
                </span>
              ) : (
                <span className="pill pill-success">{t('sim.watchClean')}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="yt-upnext-col" aria-label={t('sim.upNextAria')}>
        {upNextHighlighted.length > 0 && (
          <div className="yt-upnext-shelf">
            <div className="shelf-header" style={{ marginBottom: 10 }}>
              <span className="shelf-title" style={{ fontSize: '0.88rem' }}>
                <SparklesIcon size={15} />
                <span>{t('sim.shelfTitle')}</span>
              </span>
              <span className="pill pill-accent">{upNextHighlighted.length}</span>
            </div>
            <div className="yt-upnext-list">
              {upNextHighlighted.map((item) => renderUpNextItem(item, true))}
            </div>
          </div>
        )}

        <div className="yt-upnext-regular">
          <p className="control-group-title" style={{ marginBottom: 10 }}>
            {t('sim.upNextTitle')}
          </p>
          <div className="yt-upnext-list">
            {upNextRegular.map((item) => renderUpNextItem(item, false))}
          </div>
        </div>
      </aside>
    </div>
  );
}
