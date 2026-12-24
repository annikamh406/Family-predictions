'use client'

import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "@/utils/cn"
import { fitMap, playerMap } from "@/utils/similarity"

type Pair = [number, number]
type Props = {
    names: string[]
    bots: ReadonlySet<string>
    gaps: number[][]
    selected: Pair | null
    select: (pair: Pair | null) => void
}

type Point = { x: number; y: number }

// Keep the dots at their true plotted coordinates. Move only the labels when
// several players have similar (or identical) bets in a filtered selection.
function placeLabels(points: Point[], names: string[], width: number, height: number) {
    const labels: (Point & { w: number })[] = []
    // Place long names first. Try positions flush with the edge of each
    // obstacle so a tight cluster can still use the space between dots.
    const obstacles = points.map(p => ({ ...p, w: 26, h: 26 }))
    const order = names.map((name, i) => ({ i, w: Math.min(112, Math.max(40, name.length * 8 + 10)) }))
    for (const { i, w } of order.sort((a,b) => b.w - a.w)) {
        const { x, y } = points[i]
        const xs = [x, w/2 + 2, width - w/2 - 2], ys = [y, 15, height - 15]
        for (const p of obstacles) {
            const dx = (w + p.w)/2 + 2, dy = (26 + p.h)/2 + 2
            xs.push(p.x - dx, p.x + dx)
            ys.push(p.y + dy, p.y - dy)
        }
        let best = Infinity
        for (const cy of ys) {
            if (cy < 14 || cy > height - 14 || Math.abs(cy-y) >= best) continue
            for (const cx of xs) {
                if (cx < w/2 + 1 || cx > width - w/2 - 1) continue
                const distance = Math.hypot(cx-x, cy-y)
                if (distance >= best || obstacles.some(p =>
                    Math.abs(cx-p.x) < (p.w+w)/2 + 1 && Math.abs(cy-p.y) < (p.h+26)/2 + 1)) continue
                best = distance
                labels[i] = { x: cx, y: cy, w }
            }
        }
        labels[i] ??= { x: Math.max(w/2, Math.min(width-w/2,x)), y, w }
        obstacles.push({ ...labels[i], h: 26 })
    }
    return labels
}

function Plot({ names, bots, gaps, focus, change, pair }: Pick<Props, "names" | "bots" | "gaps"> & {
    focus: number; change: (i: number) => void; pair: Pair
}) {
    const container = useRef<HTMLDivElement>(null)
    const [width, setWidth] = useState(0)
    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
        observer.observe(container.current!)
        return () => observer.disconnect()
    }, [])
    const layout = useMemo(() => playerMap(gaps, focus), [gaps, focus])
    const height = Math.max(294, Math.min(500, Math.round(width * 0.87)), names.length * 34)
    const { points, scale } = useMemo(() => fitMap(layout, width, height), [layout, width, height])
    const captions = names.map(name => bots.has(name) ? name.replace(/^.*? The /, "") : name)
    const labels = width > 0 ? placeLabels(points, captions, width, height) : []
    const [a,b] = pair.map(i => points[i])
    const max = focus < 0 ? 0 : Math.max(...gaps[focus])
    const step = ringInterval(max)
    return <div ref={container} className="relative overflow-hidden" style={{ height }}>
        {width > 0 && <>
            <svg aria-hidden="true" className="absolute inset-0 size-full">
                {Array.from({length: Math.floor(max / step)}, (_,i) =>
                    <circle key={i} cx={points[focus].x} cy={points[focus].y} r={(i+1)*step*scale}
                        fill="none" stroke="#cbd5e1" strokeDasharray="4 4" />)}
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#0284c7" strokeWidth={2.5} />
                {labels.map((label,i) => <line key={i} x1={points[i].x} y1={points[i].y} x2={label.x} y2={label.y} stroke="#a8a29e" />)}
            </svg>
            {labels.map(({x,y,w}, i) => <button type="button" key={names[i]} aria-pressed={focus === i}
                aria-label={`Distances from ${names[i]}`} title={names[i]} onClick={() => change(focus === i ? -1 : i)}
                className={cn("group absolute -translate-x-1/2 -translate-y-1/2 rounded-md font-semibold text-sm hover:text-sky-800",
                    pair.includes(i) ? "text-sky-900" : "text-stone-700")}
                style={{left: x, top: y, width: w}}>
                <span className="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                    style={{left: points[i].x - x + w/2, top: points[i].y - y + 13}}>
                    <span className={cn("border-2 border-white shadow-sm group-hover:ring-4 group-hover:ring-sky-200",
                        bots.has(names[i]) ? "rotate-45 rounded-sm bg-violet-600" : "rounded-full bg-stone-500",
                        focus === i ? "size-5 bg-sky-900 ring-4 ring-sky-200" : pair.includes(i) ? "size-5 bg-sky-600" : "size-4")} />
                </span>
                <span className={cn("block truncate rounded-md px-1 leading-[26px] group-hover:underline",
                    focus === i ? "bg-sky-800 text-white" : pair.includes(i) ? "bg-sky-100" : "bg-stone-50")}>{captions[i]}</span>
            </button>)}
        </>}
    </div>
}

function ringInterval(max: number) {
    return [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25].find(step => max <= 5 * step) ?? 25
}

export function SimilarityMap({ names, bots, gaps, selected, select }: Props) {
    const [focus, setFocus] = useState(-1)
    function change(i: number) {
        setFocus(i)
        select(null)
    }
    const pairs = gaps.flatMap((row, a) => row.flatMap((gap, b) =>
        (focus < 0 ? b > a : a === focus && b !== a) ? [{a,b,gap}] : []))
        .sort((p,q) => p.gap - q.gap)
    const max = pairs[pairs.length-1].gap
    const active: Pair = selected ?? [pairs[0].a, pairs[0].b]
    const rank = (items: typeof pairs) => items.map(({a,b,gap}) => {
        const highlight = active.includes(a) && active.includes(b)
        return <button key={a + "-" + b} type="button" aria-pressed={!!selected && highlight}
            onClick={() => select(selected && highlight ? null : [a,b])}
            className={cn("w-full px-2 py-2 text-left rounded-md flex gap-2 items-center hover:bg-sky-100",
                highlight && "bg-sky-50 text-sky-900 font-semibold")}>
            <span className="flex-1 break-words min-w-0">{focus < 0 ? names[a] + " & " : ""}{names[b]}</span>
            {focus >= 0 && <span aria-hidden className="h-2 rounded w-1/3 bg-stone-100">
                <span className="block bg-sky-600 rounded h-full" style={{width: `${100*gap/(max || 1)}%`}} />
            </span>}
            <span className="w-10 text-right tabular-nums">{gap.toFixed(1)}</span>
        </button>
    })
    return <>
        <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 font-medium">Show
                <select className="bg-white border border-stone-300 rounded-lg px-2 py-1.5 max-w-48" value={focus}
                    onChange={e => change(Number(e.target.value))}>
                    <option value={-1}>Everyone</option>
                    {names.map((name,i) => <option key={name} value={i}>From {name}</option>)}
                </select>
            </label>
            {names.some(name => bots.has(name)) && <span className="inline-flex items-center gap-2 text-stone-600">
                <span aria-hidden className="size-2.5 rotate-45 rounded-[2px] bg-violet-600" /> Bots
            </span>}
            <p className="flex-1 min-w-52 text-stone-600">{!max ? "Every player is tied." : focus < 0 ?
                "Closer dots mean more similar bets. The map is approximate. Pick a name for exact distances from that player." :
                `Only distances from ${names[focus]} are exact. Each ring adds ${ringInterval(max)} percentage ${ringInterval(max) === 1 ? "point" : "points"}.`}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_17rem] items-center">
            {max === 0 ? <p className="text-center text-stone-600">Everyone made identical bets on these questions.</p> :
                <div className="rounded-xl border border-stone-200 bg-stone-50">
                    <Plot names={names} bots={bots} gaps={gaps} focus={focus} change={change} pair={active} />
                    <div aria-live="polite" className="flex items-center justify-center gap-2 border-t border-stone-200 px-3 py-2.5 text-sky-900">
                        <svg aria-hidden="true" width="34" height="12" className="shrink-0 fill-sky-600">
                            <rect x="5" y="5" width="24" height="2" />
                            <circle cx="5" cy="6" r="5" /><circle cx="29" cy="6" r="5" />
                        </svg>
                        <span className="break-words"><strong>{names[active[0]]} &amp; {names[active[1]]}</strong> · {gaps[active[0]][active[1]].toFixed(1)} pts apart on average</span>
                    </div>
                </div>}
            <div className="space-y-2">
                <div>
                    <h4 className="font-bold">{focus >= 0 ? `Distance from ${names[focus]}` : pairs.length <= 6 || !max ? "Pairs" : "Closest pairs"}</h4>
                    <p className="text-xs text-stone-600">Average gap in percentage points</p>
                </div>
                {focus >= 0 || pairs.length <= 6 || !max ? rank(pairs) : <>
                    <div>{rank(pairs.slice(0,3))}</div>
                    <h4 className="font-bold pt-2">Farthest apart</h4>
                    <div>{rank(pairs.slice(-3).reverse())}</div>
                </>}
                <p className="text-xs text-stone-600">Select a row to compare individual bets below.</p>
            </div>
        </div>
    </>
}
