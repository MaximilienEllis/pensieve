/**
 * Sky view. The cosmic main attraction.
 *
 * Click a star → opens the DetailPanel with its description and actions.
 * Hover a star → shows a tooltip with the title.
 * Drag empty sky → pans.
 * Scroll → zooms toward cursor.
 *
 * What's still on the to-do list (see BUILD_NOTES.md):
 *   - Drag-to-move stars (mousedown on a star → translate while dragging,
 *     call moveStar() on drop)
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { activeStarsQuery, linkStars, unlinkStars } from '../db/operations';
import type { Star, StarType } from '../db/types';
import { DetailPanel } from '../components/DetailPanel';

const TYPE_COLOR: Record<StarType, { core: string; mid: string; glow: string }> = {
  task:     { core: '#fef3c7', mid: '#fcd34d', glow: '#f59e0b' },
  idea:     { core: '#ede9fe', mid: '#c4b5fd', glow: '#a78bfa' },
  reminder: { core: '#bae6fd', mid: '#7dd3fc', glow: '#0ea5e9' },
  deadline: { core: '#fecaca', mid: '#f87171', glow: '#dc2626' },
};

// The SVG viewBox dimensions — the world coordinate system.
const VB_W = 1200;
const VB_H = 800;

interface Transform { tx: number; ty: number; sc: number; }

export function SkyView() {
  const stars = useLiveQuery(() => activeStarsQuery().toArray(), []);

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [transform, setTransform] = useState<Transform>({ tx: 0, ty: 0, sc: 1 });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  // The star armed for linking: the first star in a shift-click pair. Click
  // a second star with shift to toggle the link; same star or Esc cancels.
  const [linkPending, setLinkPending] = useState<string | null>(null);

  // Drop the pending arming if the star it points to is gone (archived,
  // deleted, snoozed) — otherwise the dashed ring would render orphaned.
  useEffect(() => {
    if (!stars || !linkPending) return;
    if (!stars.some(s => s.id === linkPending)) setLinkPending(null);
  }, [stars, linkPending]);

  // Track container size so the detail panel can clamp to viewport edges.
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

  // Pan: track drag state via refs so it doesn't trigger rerenders mid-drag.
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

  // Window-level mousemove/mouseup so the drag survives leaving the SVG.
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

  // Zoom toward the cursor: adjust translation so the world-space point under
  // the cursor stays under the cursor after the scale change.
  function onWheel(e: React.WheelEvent<SVGSVGElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    setTransform(t => {
      const newSc = Math.max(0.5, Math.min(3, t.sc * factor));
      const actualFactor = newSc / t.sc;
      const rect = svgRef.current!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      // Keep the point at (mx,my) stationary on screen as we scale.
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
      setLinkPending(null);
    }
  }

  function onStarClick(starId: string, shiftKey: boolean) {
    if (shiftKey) {
      // Shift-click never opens the panel — it's the linking gesture. If we
      // had a panel open, close it so the user can see the wiring.
      setActiveId(null);
      if (linkPending === null) {
        setLinkPending(starId);
        return;
      }
      if (linkPending === starId) {
        setLinkPending(null);   // shift-click the armed star to cancel
        return;
      }
      const a = linkPending;
      const b = starId;
      const sa = stars?.find(s => s.id === a);
      if (sa?.links.includes(b)) unlinkStars(a, b);
      else                       linkStars(a, b);
      setLinkPending(null);
      return;
    }
    // Plain click: cancel any pending arm and toggle the detail panel.
    setLinkPending(null);
    setActiveId(id => (id === starId ? null : starId));
  }

  // Esc cancels a pending link arm. (DetailPanel already handles its own Esc.)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && linkPending) setLinkPending(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [linkPending]);

  // Pairs of (from, to) for rendering links. Deduped so each pair renders
  // once — we iterate every star's links but only emit when from.id < to.id.
  const linkPairs = useMemo(() => {
    if (!stars) return [];
    const byId = new Map(stars.map(s => [s.id, s]));
    const pairs: { a: Star; b: Star; key: string }[] = [];
    for (const s of stars) {
      for (const otherId of s.links) {
        if (s.id >= otherId) continue;
        const other = byId.get(otherId);
        if (!other) continue;
        pairs.push({ a: s, b: other, key: `${s.id}|${otherId}` });
      }
    }
    return pairs;
  }, [stars]);

  // For positioning the detail panel: convert a star's world-space position
  // to screen-space coordinates inside the container.
  const activeStar = stars?.find(s => s.id === activeId) ?? null;
  const activeStarScreenPos = useMemo(() => {
    if (!activeStar || !svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    // The viewBox uses preserveAspectRatio="xMidYMid slice", which scales
    // uniformly to cover the container. Use the larger scale to match.
    const scaleX = rect.width / VB_W;
    const scaleY = rect.height / VB_H;
    const scale = Math.max(scaleX, scaleY);
    const offsetX = (rect.width - VB_W * scale) / 2;
    const offsetY = (rect.height - VB_H * scale) / 2;
    const worldX = activeStar.position.x;
    const worldY = activeStar.position.y;
    // Apply our user-controlled pan/zoom transform on top of the SVG fit.
    const screenX = offsetX + (worldX * scale) * transform.sc + transform.tx;
    const screenY = offsetY + (worldY * scale) * transform.sc + transform.ty;
    return { x: screenX, y: screenY };
  // containerSize is used as a render trigger; safe to include in deps.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStar, transform, containerSize.width, containerSize.height]);

  return (
    <div ref={containerRef} className="sky-container">
      <svg
        ref={svgRef}
        className="sky"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="Your night sky of thoughts"
        onMouseDown={onMouseDown}
        onWheel={onWheel}
        onClick={onSvgClick}
      >
        <BackgroundDust />

        <g
          className="universe"
          transform={`translate(${transform.tx} ${transform.ty}) scale(${transform.sc})`}
        >
          {/* Lines first so they sit behind the stars they connect. */}
          <g className="constellation-links">
            {linkPairs.map(p => (
              <line
                key={p.key}
                x1={p.a.position.x} y1={p.a.position.y}
                x2={p.b.position.x} y2={p.b.position.y}
                className="link-line"
              />
            ))}
          </g>
          <ConstellationLabels stars={stars ?? []} />
          {(stars ?? []).map(star => (
            <StarGroup
              key={star.id}
              star={star}
              isActive={star.id === activeId}
              isArmed={star.id === linkPending}
              onHover={(x, y) => setHover({ id: star.id, x, y })}
              onUnhover={() => setHover(h => (h?.id === star.id ? null : h))}
              onClick={shiftKey => onStarClick(star.id, shiftKey)}
            />
          ))}
        </g>

        {stars && stars.length === 0 && (
          <text x={VB_W / 2} y={VB_H / 2} textAnchor="middle" className="empty-sky">
            your sky is empty — capture something to set the first star
          </text>
        )}
      </svg>

      <div className="hint">
        {linkPending
          ? 'shift-click another star to link · esc to cancel'
          : 'drag to pan · scroll to zoom · click for detail · shift-click to link'}
      </div>

      {hover && activeId !== hover.id && (
        <Tooltip
          containerRef={containerRef}
          x={hover.x}
          y={hover.y}
          text={stars?.find(s => s.id === hover.id)?.title ?? ''}
        />
      )}

      {activeStar && (
        <DetailPanel
          star={activeStar}
          starScreenPos={activeStarScreenPos}
          containerRect={containerSize}
          onClose={() => setActiveId(null)}
        />
      )}
    </div>
  );
}

function StarGroup({
  star,
  isActive,
  isArmed,
  onHover,
  onUnhover,
  onClick,
}: {
  star: Star;
  isActive: boolean;
  isArmed: boolean;
  onHover: (x: number, y: number) => void;
  onUnhover: () => void;
  onClick: (shiftKey: boolean) => void;
}) {
  const c = TYPE_COLOR[star.type];
  return (
    <g
      className={`star-grp ${isActive ? 'active' : ''} ${isArmed ? 'armed' : ''}`}
      transform={`translate(${star.position.x},${star.position.y})`}
      onMouseEnter={e => onHover(e.clientX, e.clientY)}
      onMouseMove={e => onHover(e.clientX, e.clientY)}
      onMouseLeave={onUnhover}
      onClick={e => { e.stopPropagation(); onClick(e.shiftKey); }}
    >
      {star.type === 'deadline' && (
        <circle r={star.size * 6} fill={c.glow} className="alert" opacity={0.1} />
      )}
      {isArmed && (
        <circle
          r={star.size * 3.2}
          fill="none"
          stroke="rgba(220, 210, 255, 0.85)"
          strokeWidth={0.8}
          strokeDasharray="3 3"
          className="armed-ring"
        />
      )}
      <circle r={star.size * 4} fill={c.glow} opacity={0.08} />
      <circle r={star.size * 2.5} fill={c.glow} opacity={0.2} />
      <circle r={star.size * 1.6} fill={c.mid} opacity={0.5} />
      <circle r={star.size} fill={c.core} className="glow" />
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
  // Convert client coords to container-relative coords.
  const rect = containerRef.current?.getBoundingClientRect();
  if (!rect) return null;
  return (
    <div className="sky-tooltip" style={{ left: x - rect.left + 14, top: y - rect.top + 14 }}>
      {text}
    </div>
  );
}

/**
 * Faint text labels above each constellation, placed at the centroid of
 * the constellation's stars. Re-computed whenever stars change, which is
 * cheap (a single pass through the active stars).
 *
 * The label sits 25px above the topmost star in the constellation rather
 * than at the centroid, so it doesn't overlap any star. Solo stars
 * (constellations of one) get no label — they don't need one yet.
 */
function ConstellationLabels({ stars }: { stars: Star[] }) {
  const labels = useMemo(() => {
    const groups = new Map<string, Star[]>();
    for (const s of stars) {
      const arr = groups.get(s.constellation) ?? [];
      arr.push(s);
      groups.set(s.constellation, arr);
    }
    return Array.from(groups.entries())
      .filter(([, ss]) => ss.length > 1)
      .map(([name, ss]) => {
        const cx = ss.reduce((sum, s) => sum + s.position.x, 0) / ss.length;
        const topY = Math.min(...ss.map(s => s.position.y - s.size * 4));
        return { name, x: cx, y: topY - 18 };
      });
  }, [stars]);

  return (
    <g className="constellation-labels">
      {labels.map(l => (
        <text key={l.name} x={l.x} y={l.y} textAnchor="middle" className="const-label">
          {l.name.toUpperCase()}
        </text>
      ))}
    </g>
  );
}

/** A scatter of faint background stars for atmosphere. Static, no interaction. */
function BackgroundDust() {
  // Deterministic positions so the dust doesn't reshuffle on every render.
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
