/**
 * Archive view — the "memory galaxy".
 *
 * Same SVG scaffolding as SkyView, but pulled from the archived-star
 * stream and rendered as a quiet, dim, frozen sky: no twinkle, no
 * deadline pulse, the whole universe at 40% opacity. Stars sit at
 * their original positions (the place they were when archived — that's
 * part of the memory).
 *
 * Click opens a read-only ArchivedDetailPanel with a Restore action.
 *
 * Note: this duplicates pan/zoom and projection logic from SkyView on
 * purpose. The two views will diverge as features grow (drag-to-move
 * and falling-star animation belong only on the live sky); a shared
 * parent would prematurely couple them.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { archivedStarsQuery } from '../db/operations';
import type { Star, StarType } from '../db/types';
import { ArchivedDetailPanel } from '../components/ArchivedDetailPanel';

const TYPE_COLOR: Record<StarType, { core: string; mid: string; glow: string }> = {
  task:     { core: '#fef3c7', mid: '#fcd34d', glow: '#f59e0b' },
  idea:     { core: '#ede9fe', mid: '#c4b5fd', glow: '#a78bfa' },
  reminder: { core: '#bae6fd', mid: '#7dd3fc', glow: '#0ea5e9' },
  deadline: { core: '#fecaca', mid: '#f87171', glow: '#dc2626' },
};

const VB_W = 1200;
const VB_H = 800;

interface Transform { tx: number; ty: number; sc: number; }

export function ArchiveView() {
  const stars = useLiveQuery(() => archivedStarsQuery().toArray(), []);

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [transform, setTransform] = useState<Transform>({ tx: 0, ty: 0, sc: 1 });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setContainerSize({ width, height });
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const dragRef = useRef<{ startX: number; startY: number; startTx: number; startTy: number } | null>(null);

  function onMouseDown(e: React.MouseEvent<SVGSVGElement>) {
    if ((e.target as Element).closest('.star-grp')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTx: transform.tx,
      startTy: transform.ty,
    };
    svgRef.current?.classList.add('dragging');
  }

  useEffect(() => {
    function onMove(e: MouseEvent) {
      const d = dragRef.current;
      if (!d) return;
      setTransform(t => ({ ...t, tx: d.startTx + (e.clientX - d.startX), ty: d.startTy + (e.clientY - d.startY) }));
    }
    function onUp() {
      dragRef.current = null;
      svgRef.current?.classList.remove('dragging');
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  function onWheel(e: React.WheelEvent<SVGSVGElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    setTransform(t => {
      const newSc = Math.max(0.5, Math.min(3, t.sc * factor));
      const actualFactor = newSc / t.sc;
      const rect = svgRef.current!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      return {
        sc: newSc,
        tx: mx - (mx - t.tx) * actualFactor,
        ty: my - (my - t.ty) * actualFactor,
      };
    });
  }

  function onSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!(e.target as Element).closest('.star-grp')) {
      setActiveId(null);
    }
  }

  const activeStar = stars?.find(s => s.id === activeId) ?? null;
  const activeStarScreenPos = useMemo(() => {
    if (!activeStar || !svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = rect.width / VB_W;
    const scaleY = rect.height / VB_H;
    const scale = Math.max(scaleX, scaleY);
    const offsetX = (rect.width - VB_W * scale) / 2;
    const offsetY = (rect.height - VB_H * scale) / 2;
    const worldX = activeStar.position.x;
    const worldY = activeStar.position.y;
    const screenX = offsetX + (worldX * scale) * transform.sc + transform.tx;
    const screenY = offsetY + (worldY * scale) * transform.sc + transform.ty;
    return { x: screenX, y: screenY };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStar, transform, containerSize.width, containerSize.height]);

  const hoveredStar = hover ? stars?.find(s => s.id === hover.id) : null;

  return (
    <div ref={containerRef} className="sky-container archive-sky">
      <svg
        ref={svgRef}
        className="sky"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="Your archive of completed thoughts"
        onMouseDown={onMouseDown}
        onWheel={onWheel}
        onClick={onSvgClick}
      >
        <BackgroundDust />

        <g
          className="universe archive-universe"
          opacity={0.4}
          transform={`translate(${transform.tx} ${transform.ty}) scale(${transform.sc})`}
        >
          {(stars ?? []).map(star => (
            <ArchivedStarGroup
              key={star.id}
              star={star}
              isActive={star.id === activeId}
              onHover={(x, y) => setHover({ id: star.id, x, y })}
              onUnhover={() => setHover(h => (h?.id === star.id ? null : h))}
              onClick={() => setActiveId(id => (id === star.id ? null : star.id))}
            />
          ))}
        </g>

        {stars && stars.length === 0 && (
          <text x={VB_W / 2} y={VB_H / 2} textAnchor="middle" className="empty-sky">
            no archived thoughts yet — completed stars will rest here
          </text>
        )}
      </svg>

      <div className="hint">a quiet record · click a star to revisit or restore</div>

      {hover && hoveredStar && activeId !== hover.id && (
        <Tooltip
          containerRef={containerRef}
          x={hover.x}
          y={hover.y}
          text={`${hoveredStar.title} · archived ${formatArchivedDate(hoveredStar.archivedAt)}`}
        />
      )}

      {activeStar && (
        <ArchivedDetailPanel
          star={activeStar}
          starScreenPos={activeStarScreenPos}
          containerRect={containerSize}
          onClose={() => setActiveId(null)}
        />
      )}
    </div>
  );
}

function ArchivedStarGroup({
  star,
  isActive,
  onHover,
  onUnhover,
  onClick,
}: {
  star: Star;
  isActive: boolean;
  onHover: (x: number, y: number) => void;
  onUnhover: () => void;
  onClick: () => void;
}) {
  const c = TYPE_COLOR[star.type];
  // Deliberately omits the deadline alert ring and the .glow / .alert
  // classes — the archive sky is frozen, no animations.
  return (
    <g
      className={`star-grp ${isActive ? 'active' : ''}`}
      transform={`translate(${star.position.x},${star.position.y})`}
      onMouseEnter={e => onHover(e.clientX, e.clientY)}
      onMouseMove={e => onHover(e.clientX, e.clientY)}
      onMouseLeave={onUnhover}
      onClick={e => { e.stopPropagation(); onClick(); }}
    >
      <circle r={star.size * 4} fill={c.glow} opacity={0.06} />
      <circle r={star.size * 2.5} fill={c.glow} opacity={0.15} />
      <circle r={star.size * 1.6} fill={c.mid} opacity={0.4} />
      <circle r={star.size} fill={c.core} opacity={0.85} />
    </g>
  );
}

function Tooltip({
  containerRef,
  x,
  y,
  text,
}: {
  containerRef: React.RefObject<HTMLDivElement>;
  x: number;
  y: number;
  text: string;
}) {
  const rect = containerRef.current?.getBoundingClientRect();
  if (!rect) return null;
  return (
    <div className="sky-tooltip" style={{ left: x - rect.left + 14, top: y - rect.top + 14 }}>
      {text}
    </div>
  );
}

function formatArchivedDate(ts: number | undefined): string {
  if (ts === undefined) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function BackgroundDust() {
  const dust = Array.from({ length: 160 }, (_, i) => {
    let s = (i * 9301 + 49297) % 233280;
    const next = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    return { cx: next() * VB_W, cy: next() * VB_H, r: next() * 0.8 + 0.2, opacity: next() * 0.55 + 0.15 };
  });
  return (
    <g className="dust">
      {dust.map((d, i) => (
        <circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill="#ffffff" opacity={d.opacity} />
      ))}
    </g>
  );
}
