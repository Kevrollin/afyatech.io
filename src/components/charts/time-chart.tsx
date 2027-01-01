import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { formatNumber } from '@/lib/format'
import { axisTicks, labelledPoints, separateLabels } from './scale'

export interface Series {
  name: string
  color: string
}
export interface TimePoint {
  /** Short, for the axis: 6 Jan */
  label: string
  /** Complete, for the tooltip and the table: Wed, 6 Jan */
  title: string
  values: number[]
}

const HEIGHT = 232
const TOP = 12
const BOTTOM = 28
const LEFT = 36

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Counts over time: lines for several series, columns for a single one. */
export function TimeChart({ points, series, kind, label }: { points: TimePoint[]; series: Series[]; kind: 'line' | 'column'; label: string }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)

  const ticks = axisTicks(Math.max(...points.flatMap((point) => point.values), 0))
  const top = ticks.at(-1)!
  // The names of the lines stand at their ends when there is room.
  const endLabels = kind === 'line' && series.length > 1 && width >= 560
  const right = endLabels ? 76 : 10
  const plot = Math.max(0, width - LEFT - right)
  const slot = points.length ? plot / points.length : 0
  const x = (index: number) => LEFT + (kind === 'column' ? (index + 0.5) * slot : points.length > 1 ? (index * plot) / (points.length - 1) : plot / 2)
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM)
  const shown = labelledPoints(points.length, plot, 62)
  const column = Math.min(24, Math.max(2, slot - 2))

  const move = (event: PointerEvent) => {
    const offset = event.clientX - ref.current!.getBoundingClientRect().left - LEFT
    const index = kind === 'column' ? Math.floor(offset / slot) : Math.round((offset / plot) * (points.length - 1))
    setActive(Math.min(points.length - 1, Math.max(0, index)))
  }
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    setActive((index) => Math.min(points.length - 1, Math.max(0, (index ?? (step > 0 ? -1 : points.length)) + step)))
  }

  const ends = endLabels ? separateLabels(series.map((_, i) => y(points.at(-1)!.values[i]!)), 18, y(0)) : []
  const point = active === null ? null : points[active]

  return (
    <div ref={ref} className="relative" style={{ height: HEIGHT }}>
      {width > 0 && points.length > 0 && (
        <svg
          width={width} height={HEIGHT} role="img" aria-label={`${label}. The table view lists every value.`} tabIndex={0} className="block touch-pan-y"
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)} onKeyDown={onKey} onBlur={() => setActive(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={LEFT + plot} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--color-edge)' : 'var(--color-line)'} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={LEFT - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={13} fill="var(--color-muted)" className="tabular-nums">{formatNumber(tick)}</text>
            </g>
          ))}
          {points.map((entry, index) => shown.has(index) && (
            // A label near the right edge ends there instead of being cut off.
            <text key={index} {...(x(index) + 22 > width ? { x: width, textAnchor: 'end' } : { x: x(index), textAnchor: 'middle' })} y={HEIGHT - 8} fontSize={13} fill="var(--color-muted)">{entry.label}</text>
          ))}
          {kind === 'column' ? points.map((entry, index) => {
            const value = entry.values[0]!
            const height = y(0) - y(value)
            const radius = Math.min(4, column / 2, height)
            const [left, bottom] = [x(index) - column / 2, y(0)]
            return value > 0 && (
              <path
                key={index} fill={series[0]!.color} opacity={active === null || active === index ? 1 : 0.45}
                d={`M${left},${bottom}v${-(height - radius)}q0,${-radius} ${radius},${-radius}h${column - 2 * radius}q${radius},0 ${radius},${radius}v${height - radius}z`}
              />
            )
          }) : (
            <>
              {active !== null && <line x1={x(active)} x2={x(active)} y1={TOP} y2={y(0)} stroke="var(--color-edge)" strokeWidth={1} shapeRendering="crispEdges" />}
              {series.map((entry, i) => (
                <path
                  key={entry.name} fill="none" stroke={entry.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
                  d={points.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value.values[i]!).toFixed(1)}`).join('')}
                />
              ))}
              {active !== null && series.map((entry, i) => (
                <circle key={entry.name} cx={x(active)} cy={y(points[active]!.values[i]!)} r={4.5} fill={entry.color} stroke="var(--color-white)" strokeWidth={2} />
              ))}
              {endLabels && series.map((entry, i) => (
                <text key={entry.name} x={LEFT + plot + 10} y={ends[i]} dy="0.32em" fontSize={14} fontWeight={500} fill="var(--color-body)">{entry.name}</text>
              ))}
            </>
          )}
        </svg>
      )}
      {point && active !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-32 rounded-md border border-line bg-white px-3 py-2 text-[0.9375rem] whitespace-nowrap shadow-float"
          style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
        >
          <p className="font-semibold text-ink">{point.title}</p>
          {series.map((entry, i) => (
            <p key={entry.name} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2"><Swatch color={entry.color} kind={kind} />{entry.name}</span>
              <span className="font-semibold text-ink tabular-nums">{formatNumber(point.values[i]!)}</span>
            </p>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">{point && `${point.title}: ${series.map((entry, i) => `${entry.name} ${point.values[i]}`).join(', ')}`}</p>
    </div>
  )
}

export function Swatch({ color, kind }: { color: string; kind: 'line' | 'column' }) {
  return <span aria-hidden className={kind === 'line' ? 'h-0.5 w-4 rounded-full' : 'size-3 rounded-sm'} style={{ background: color }} />
}
