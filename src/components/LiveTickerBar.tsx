import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type LiveTickerLine } from '../lib/liveTicker';

interface LiveTickerBarProps {
  lines: LiveTickerLine[];
  forceDarkTextWhite?: boolean;
}

const MEDIUM_SPEED_PX_PER_SEC = 78;

function LiveTickerBarBase({
  lines,
  forceDarkTextWhite = false,
}: LiveTickerBarProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);

  const trackKey = useMemo(
    () => lines.map((l) => `${l.id}:${l.isBold ? 'b' : 'n'}:${l.text}`).join('|'),
    [lines]
  );

  useEffect(() => {
    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!track || !viewport || lines.length === 0) return;

    const updateDuration = () => {
      const totalDistancePx = track.scrollWidth || viewport.clientWidth * 2;
      const seconds = Math.max(8, Number((totalDistancePx / MEDIUM_SPEED_PX_PER_SEC).toFixed(2)));
      track.style.setProperty('--ticker-duration', `${seconds}s`);
    };

    updateDuration();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateDuration);
      observer.observe(viewport);
      observer.observe(track);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateDuration);
    return () => window.removeEventListener('resize', updateDuration);
  }, [trackKey, lines.length]);

  if (lines.length === 0) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Live Announcement Ticker"
      data-paused={paused ? 'true' : 'false'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      onTouchCancel={() => setPaused(false)}
      className="live-ticker-wrapper w-full flex items-center overflow-hidden select-none"
    >
      <span className="shrink-0 inline-flex items-center gap-1 sm:gap-1.5 mr-2.5 sm:mr-3 px-2 py-0.5 rounded bg-red-600 text-white text-[9.5px] sm:text-[11px] font-extrabold tracking-wider uppercase shadow-sm leading-none">
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"
        />
        <span>LIVE</span>
      </span>

      <div ref={viewportRef} className="flex-1 min-w-0 overflow-hidden">
        <div key={trackKey} ref={trackRef} className="live-ticker-track">
          {lines.map((line, idx) => (
            <span key={line.id} className="inline-flex items-center">
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className="mx-5 text-red-400 font-extrabold text-[11px]"
                >
                  ●
                </span>
              )}
              <span
                className={`text-[12.5px] sm:text-[14px] lg:text-[15px] tracking-wide leading-tight ${
                  forceDarkTextWhite
                    ? 'text-white'
                    : 'text-[#0F172A] dark:text-white'
                } ${line.isBold ? 'font-bold' : 'font-normal'}`}
              >
                {line.text}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const LiveTickerBar = memo(LiveTickerBarBase);
export default LiveTickerBar;
