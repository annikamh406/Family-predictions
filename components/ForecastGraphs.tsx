'use client'

import { useMemo, useState, type ReactNode } from "react"
import { BOT_NAMES } from "@/utils/bots"
import { cn } from "@/utils/cn"
import type { ResultsProps } from "@/utils/playerStats"
import { labels } from "@/utils/sentiment"
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/utils/predictions"
import { formatScore, type ScoringRule } from "@/utils/scoring"
import { betFor, buildForecasts, calibration, duel, eventScore, pairGaps, totalScore, withBotBets, withoutOne, type EventRow } from "@/utils/forecastGraphs"
import { averageGaps } from "@/utils/similarity"
import { SimilarityMap } from "./SimilarityMap"
import { SentimentLabel } from "./SentimentLabel"

const views = ["Surprises", "Disagreement", "Who thinks alike?", "Head to head", "Calibration", "By author", "What if?"] as const
type View = typeof views[number]
type Data = { rows: EventRow[]; names: string[]; rule: ScoringRule }
const bots = new Set(Object.values(BOT_NAMES))
const control = "bg-white border border-stone-300 rounded-lg px-2 py-1.5 max-w-full text-sm"
const note = "text-sm text-stone-600"
const pct = (value: number) => `${Number(value.toFixed(1))}%`
const display = (names: string[], i: number) => i === -1 ? "Family average" : names[i]
const scoreHint = (rule: ScoringRule) => rule === "brier" ? "Lower Brier scores win." : "Higher point totals win."
const outcome = (row: EventRow) => row.prediction.did_happen === null ? "Pending" : row.prediction.did_happen ? "Happened" : "Didn’t happen"

export function ForecastGraphs({ predictions, bets, scoringRule }: ResultsProps) {
    const [view, setView] = useState<View>("Surprises")
    const [category, setCategory] = useState("")
    const [sentiment, setSentiment] = useState("")
    const [author, setAuthor] = useState("")
    const [includeBots, setIncludeBots] = useState(false)
    const [heatmap, setHeatmap] = useState(false)
    const { family, comparison } = useMemo(() => {
        const family = buildForecasts(predictions, bets.filter(b => !bots.has(b.user?.username ?? "")))
        const comparison = withBotBets(family, bets.filter(b => bots.has(b.user?.username ?? "")))
        return { family, comparison }
    }, [predictions, bets])
    const comparing = view === "Who thinks alike?"
    const showBots = comparing && includeBots
    const { names, rows: all } = showBots ? comparison : family
    const botCount = comparison.names.length - family.names.length
    const authors = [...new Set(predictions.flatMap(p => p.user?.username ?? []))].sort()
    const rows = all.filter(({ prediction: p }) => (!category || p.category === category)
        && (!sentiment || (p.sentiment ?? "unlabeled") === sentiment)
        && (!author || p.user?.username === author))
    const data = { rows, names, rule: scoringRule }
    const resolved = rows.filter(r => r.prediction.did_happen !== null).length

    if (!names.length) return <p className={note}>Graphs will appear when someone places a bet.</p>
    return (
        <section className="rounded-2xl border border-stone-200 bg-white text-sm shadow-sm">
            <div className="space-y-3 border-b border-stone-200 p-3 sm:p-4">
                <nav aria-label="Choose a graph" className="flex flex-wrap gap-1.5">
                    {views.map(name => <button type="button" key={name} aria-pressed={name === view} onClick={() => setView(name)}
                        className="rounded-lg bg-stone-100 hover:bg-stone-200 px-3 py-2 font-medium aria-pressed:bg-sky-800 aria-pressed:text-white">{name}</button>)}
                </nav>
                <div className="flex items-center flex-wrap gap-2">
                    <select className={control} aria-label="Filter by sentiment" value={sentiment} onChange={e => setSentiment(e.target.value)}>
                        <option value="">All sentiments</option>
                        {labels.map(l => <option key={l} value={l}>{l[0].toUpperCase() + l.slice(1)}</option>)}
                    </select>
                    <select className={control} aria-label="Filter by likelihood" value={category} onChange={e => setCategory(e.target.value)}>
                        <option value="">All likelihoods</option>
                        {CATEGORY_ORDER.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                    </select>
                    <select className={control} aria-label="Filter by author" value={author} onChange={e => setAuthor(e.target.value)}>
                        <option value="">All authors</option>
                        {authors.map(name => <option key={name}>{name}</option>)}
                    </select>
                    {comparing && (botCount ? <button type="button" role="switch" aria-checked={includeBots}
                        onClick={() => setIncludeBots(!includeBots)}
                        className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-50">
                        <span aria-hidden className={cn("flex h-5 w-9 items-center rounded-full p-0.5", includeBots ? "bg-sky-800" : "bg-stone-300")}>
                            <span className={cn("size-4 rounded-full bg-white shadow-sm transition-transform", includeBots && "translate-x-4")} />
                        </span>
                        Include bots
                    </button> : <span className={note}>No saved bot bets this year.</span>)}
                    {(author || category || sentiment) && <button type="button" onClick={() => { setCategory(""); setAuthor(""); setSentiment("") }} className="py-1 underline">Clear filters</button>}
                </div>
                <p className="text-xs text-stone-600">{rows.length} of {all.length} events · {resolved} resolved · {family.names.length} players · {showBots ? `${botCount} bots` : "No bots"} · Missing bets count as 50%</p>
            </div>
            <div key={JSON.stringify([view, category, sentiment, author, showBots])} className="space-y-4 p-3 sm:p-5">
                {!rows.length ? <p>No events match these filters.</p> :
                    view === "Surprises" || view === "Disagreement" ? <RankedEvents {...data} surprise={view === "Surprises"} /> :
                    view === "Calibration" ? <Calibration {...data} /> :
                    comparing ? <Matrix {...data} authors={false} heatmap={heatmap} setHeatmap={setHeatmap} /> :
                    view === "By author" ? <Matrix {...data} authors /> :
                    view === "What if?" ? <WhatIf {...data} /> :
                    <HeadToHead {...data} />}
            </div>
        </section>
    )
}

function Intro({ title, children }: { title: string; children: ReactNode }) {
    return <div className="space-y-1"><h3 className="font-bold text-lg text-stone-800">{title}</h3><p className={note}>{children}</p></div>
}

function Meter({ value, className = "bg-sky-600" }: { value: number; className?: string }) {
    return <span aria-hidden className="block bg-stone-100 h-2.5 rounded overflow-hidden">
        <span className={cn("block h-full rounded", className)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </span>
}

function PlayerSelect({ names, value, change, title }: {
    names: string[]; value: number; change: (v: number) => void; title: string
}) {
    return <select aria-label={title} value={value} onChange={e => change(Number(e.target.value))} className={control}>
        <option value={-1}>Family average</option>
        {names.map((name,i) => <option key={name} value={i}>{name}</option>)}
    </select>
}

// One drill-down shared by all graphs, including filtered and unresolved events.
function EventDetails({ row, names, rule }: Omit<Data, "rows"> & { row: EventRow }) {
    const ordered = names.map((name, i) => ({ name, i, bet: row.bets[i] })).sort((a,b) => b.bet - a.bet)
    return (
        <div className="p-3 rounded-lg bg-stone-50 space-y-2">
            <div className="flex flex-wrap gap-2 items-center text-xs">
                <strong>{outcome(row)}</strong> · {row.prediction.user?.username} · {CATEGORY_LABELS[row.prediction.category]}
                <SentimentLabel sentiment={row.prediction.sentiment} />
            </div>
            <div className="text-xs text-stone-600 flex justify-between gap-2">
                <span>Family average {pct(row.consensus)}</span><span>{rule === "brier" ? "Brier score" : "Points"}</span>
            </div>
            {ordered.map(({ name, i, bet }) => (
                <div key={name} className="grid grid-cols-[minmax(3rem,1fr)_2fr_3rem_3.5rem] items-center gap-1 sm:gap-3 tabular-nums text-xs sm:text-sm">
                    <span className="break-words">{name}{row.defaults[i] && "*"}</span>
                    <div className="relative bg-white rounded">
                        <Meter value={bet} />
                        <span className="absolute -top-1 -bottom-1 w-px bg-stone-800" style={{left: `${row.consensus}%`}} />
                    </div>
                    <span className="text-right">{pct(bet)}</span>
                    <span className="text-right">{formatScore(eventScore(row, i, rule), rule)}</span>
                </div>
            ))}
            <p className="text-xs text-stone-500">The line marks the family average.{row.defaults.some(Boolean) && " * Default bet"}</p>
        </div>
    )
}

type ChartItem = { row: EventRow; chart: ReactNode }
function EventList({ items, names, rule }: Omit<Data,"rows"> & { items: ChartItem[] }) {
    if (!items.length) return <p className={note}>No resolved events in this selection.</p>
    return <div className="divide-y divide-stone-100">
        {items.map(({row, chart}) => (
            <details key={row.prediction.id} className="group py-1">
                <summary className="cursor-pointer list-none flex items-center gap-2 py-2 px-1 rounded-lg hover:bg-stone-50">
                    <span aria-hidden className="text-stone-500 group-open:rotate-90">▸</span>
                    <span className="flex-1 min-w-0 grid sm:grid-cols-2 items-center gap-2 sm:gap-5">
                        <span className="text-stone-800 leading-snug break-words">{row.prediction.description}</span>
                        <span className="block text-xs sm:text-sm tabular-nums">{chart}</span>
                    </span>
                </summary>
                <EventDetails row={row} names={names} rule={rule} />
            </details>
        ))}
    </div>
}

function RankedEvents({ rows, names, rule, surprise }: Data & { surprise: boolean }) {
    const items = rows.flatMap(row => {
        const value = surprise ? row.surprise : row.spread
        if (value === null) return []
        return [{ row, value, chart: <>
            <span className="flex justify-between gap-1 mb-1">
                <span>{surprise ? `${pct(row.consensus)} bet · ${outcome(row)}` : `${pct(Math.min(...row.bets))} to ${pct(Math.max(...row.bets))}`}</span>
                <strong>{surprise ? pct(value) : `${value.toFixed(1)} pts`}</strong>
            </span>
            <Meter value={surprise ? value : value * 2} className={surprise ? "bg-orange-500" : "bg-violet-500"} />
        </> }]
    }).sort((a,b) => b.value - a.value)
    return <>
        <Intro title={surprise ? "What caught the family off guard?" : "Which events divided the family?"}>
            {surprise ? "The bar shows the average probability given to the losing side. If we gave an event 10% and it happened, that’s a 90% surprise." :
                "The range shows the lowest and highest bets. Bars show how far bets spread around the average (standard deviation in percentage points, from 0 to 50)."}
            {" "}Select any event to compare everyone’s bets.
        </Intro>
        <EventList items={items} names={names} rule={rule} />
    </>
}

function TwoPlayers({ names, first, second, choose }: { names: string[]; first: number; second: number; choose: (pair: [number,number]) => void }) {
    return <div className="flex flex-wrap items-center gap-2">
        <PlayerSelect names={names} title="First player" value={first} change={n => choose([n,n === second ? first : second])} />
        <span>vs.</span>
        <PlayerSelect names={names} title="Second player" value={second} change={n => choose([n === first ? second : first,n])} />
    </div>
}

function HeadToHead({ rows, names, rule }: Data) {
    const [[a,b], choose] = useState<[number, number]>([0, names.length > 1 ? 1 : -1])
    const results = duel(rows,a,b,rule)
    const wins = results.filter(r => r.advantage > 0).length
    const losses = results.filter(r => r.advantage < 0).length
    const first = display(names,a), second = display(names,b)
    return <>
        <Intro title="Which bets made the difference?">
            {scoreHint(rule)} Bars point toward the player who did better on each event. Longer bars mean a bigger score difference. The family average is one forecast per event, including both players.
        </Intro>
        <TwoPlayers names={names} first={a} second={b} choose={choose} />
        <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center text-center text-xs sm:text-sm">
            <div className="p-2 rounded-lg bg-sky-50 text-sky-900 break-words"><strong>{first}</strong><div>{wins} won · {formatScore(totalScore(rows,a,rule),rule)}</div></div>
            <span>{results.length - wins - losses} tied</span>
            <div className="p-2 rounded-lg bg-violet-50 text-violet-900 break-words"><strong>{second}</strong><div>{losses} won · {formatScore(totalScore(rows,b,rule),rule)}</div></div>
        </div>
        <EventList names={names} rule={rule} items={results.map(({row, advantage}) => ({
            row, chart: <>
                <span className="flex justify-between gap-1 mb-1">
                    <span>{pct(betFor(row,a))}</span>
                    <strong>{advantage === 0 ? "Tie" : `${advantage > 0 ? first : second} by ${Number(Math.abs(advantage).toFixed(4))}`}</strong>
                    <span>{pct(betFor(row,b))}</span>
                </span>
                <span className="block relative h-3 rounded bg-stone-100">
                    <span className="absolute h-full left-1/2 w-px bg-stone-500"/>
                    <span className={cn("absolute h-full rounded-sm", advantage > 0 ? "right-1/2 bg-sky-600" : "left-1/2 bg-violet-500")}
                        style={{ width: `${Math.abs(advantage) * (rule === "brier" ? 50 : 0.5)}%` }}/>
                </span>
            </>
        }))} />
    </>
}

function Calibration({ rows, names, rule }: Data) {
    const [player, setPlayer] = useState(-1)
    const [width, setWidth] = useState<10 | 20>(20)
    const [selected, select] = useState<number | null>(null)
    const bins = calibration(rows,player,width)
    const picked = selected === null ? null : bins[selected]
    const x = (n: number) => 46 + 3.3 * n
    const y = (n: number) => 227 - 1.98 * n
    const ticks = [0,20,40,60,80,100]
    return <>
        <Intro title="How often did events happen at each probability?">
            Each dot groups similar bets on resolved events. Above the line, events happened more often than predicted. Below it, they happened less often. Larger dots include more events. Small groups can be misleading.
        </Intro>
        <div className="flex flex-wrap gap-2">
            <PlayerSelect title="Calibration for" names={names} value={player} change={v => { setPlayer(v); select(null) }} />
            <select aria-label="Group bets by" value={width} onChange={e => { setWidth(e.target.value === "10" ? 10 : 20); select(null) }} className={control}>
                <option value="20">20-point groups</option><option value="10">10-point groups</option>
            </select>
        </div>
        {bins.some(bin => bin.events.length) ? <div className="grid md:grid-cols-[3fr_2fr] gap-4 items-center">
            <svg viewBox="0 0 404 270" className="w-full" role="img" aria-label="Predicted probability versus actual frequency. Select a group below to see the underlying bets.">
                <text x="46" y="12" fontSize="11" fill="#44403c">Actually happened</text>
                {ticks.map(tick => <g key={tick} fontSize="11" fill="#57534e">
                    <path d={`M46 ${y(tick)}H376 M${x(tick)} 29V227`} stroke="#e7e5e4" />
                    <text x={39} y={y(tick)+4} textAnchor="end">{tick}%</text>
                    <text x={x(tick)} y={244} textAnchor="middle">{tick}%</text>
                </g>)}
                <path d="M46 227L376 29" stroke="#57534e" strokeDasharray="5 4" strokeWidth="1.5"/>
                <text x={211} y={264} textAnchor="middle" fontSize="12" fill="#44403c">Average bet</text>
                {bins.map((bin,i) => bin.expected !== null && bin.actual !== null && (
                    <circle key={i} cx={x(bin.expected)} cy={y(bin.actual)} r={Math.sqrt(bin.events.length)*2.6+3}
                        fill={picked === bin ? "#7c3aed" : "#0369a1"} fillOpacity=".85" stroke="white" strokeWidth="1.5"
                        className="cursor-pointer" onClick={() => select(picked === bin ? null : i)}>
                        <title>{pct(bin.expected)} average · {bin.yes} of {bin.events.length} happened</title>
                    </circle>
                ))}
            </svg>
            <div className="text-xs tabular-nums">
                <div className="grid grid-cols-3 text-center pb-1 font-semibold"><span>Bet range</span><span>Mean bet</span><span>Happened</span></div>
                {bins.map((bin,i) => (
                    <button type="button" key={i} aria-pressed={bin === picked} disabled={!bin.events.length}
                        className="w-full grid grid-cols-3 items-center py-2 border-t border-stone-100 hover:bg-stone-50 aria-pressed:bg-violet-100 disabled:text-stone-400"
                        onClick={() => select(picked === bin ? null : i)}>
                        <span>{bin.start}–{bin.end === 100 ? "100" : `<${bin.end}`}%</span>
                        <span>{bin.expected === null ? "—" : pct(bin.expected)}</span>
                        <span>{bin.actual === null ? "—" : `${pct(bin.actual)} (${bin.yes}/${bin.events.length})`}</span>
                    </button>
                ))}
                <p className="pt-2 text-stone-600">Select a range to see the events. The family average uses one mean bet per event.</p>
            </div>
        </div> : <p>No resolved events in this selection.</p>}
        {picked && <EventList names={names} rule={rule} items={picked.events.map(row => ({
            row, chart: <span>{display(names,player)} · {pct(betFor(row,player))} · {outcome(row)}</span>
        }))} />}
    </>
}

function Matrix({ names, rows, authors, rule, heatmap, setHeatmap }: Data & (
    { authors: true; heatmap?: never; setHeatmap?: never } |
    { authors: false; heatmap: boolean; setHeatmap: (value: boolean) => void }
)) {
    const columns = authors ? [...new Set(rows.flatMap(r => r.prediction.user?.username ?? []))].sort() : names
    const [selected, select] = useState<[number, number] | null>(null)
    const gaps = useMemo(() => authors ? [] : averageGaps(rows), [authors, rows])
    const group = (col: number) => rows.filter(row => row.prediction.user?.username === columns[col])
    const entries = names.map((_,i) => columns.map((_,j) => authors
        ? totalScore(group(j), i, rule) : i === j ? null : gaps[i][j]))
    const values = entries.flatMap(row => row.flatMap(n => n ?? []))
    const min = Math.min(...values), max = Math.max(...values)
    const [a,b] = selected ?? [0,0]
    const details = () => authors ? group(b).map(row => ({
        row, chart: <span>{pct(row.bets[a])} · {outcome(row)} · {formatScore(eventScore(row,a,rule), rule)}</span>,
    })) : pairGaps(rows,a,b).map(({ row, gap }) => ({
        row, chart: <>
            <span className="flex justify-between mb-1"><span>{pct(row.bets[a])}</span><strong>{gap} pts apart</strong><span>{pct(row.bets[b])}</span></span>
            <Meter value={gap} className="bg-violet-500" />
        </>,
    }))
    return <>
        {authors ? <Intro title="Who reads each author best?">
            Rows are bettors. Columns are the people who wrote the questions. Darker cells mark better scores within each column. Select a cell to inspect those bets. {scoreHint(rule)}
        </Intro> : <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-lg text-stone-800">Who thinks alike?</h3>
            <div role="group" aria-label="Compare players" className="flex rounded-lg bg-stone-100 p-1">
                {["Map", "Heatmap"].map((label, i) => <button key={label} type="button" aria-pressed={heatmap === (i === 1)}
                    className="px-3 py-1.5 rounded-md font-medium aria-pressed:bg-white aria-pressed:shadow-sm aria-pressed:text-sky-800"
                    onClick={() => setHeatmap(i === 1)}>{label}</button>)}
            </div>
        </div>}
        {!values.length ? <p>{authors ? "No resolved questions with an author." : "At least two players are needed."}</p> :
        !authors && !heatmap ? <SimilarityMap names={names} bots={bots} gaps={gaps} selected={selected} select={select} /> :
        <>
        {!authors && <p className={note}>Each square shows how many percentage points apart two players’ bets were on average. Darker squares mean closer bets. Select a pair to see their biggest differences first.</p>}
        <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-center text-xs tabular-nums">
                <thead><tr>
                    <th className="sticky left-0 z-10 text-left bg-white">{authors ? "Bettor ↓" : "Player"}</th>
                    {columns.map(name => <th key={name} className="px-1 py-2 break-words max-w-28">{name}</th>)}
                </tr></thead>
                <tbody>{names.map((name,i) => <tr key={name}>
                    <th scope="row" className="sticky left-0 z-10 px-1 text-left bg-white break-words max-w-28">{name}</th>
                    {entries[i].map((value,j) => {
                        if (value === null) return <td key={j} className="text-stone-400">—</td>
                        const scores = entries.flatMap(row => row[j] ?? [])
                        const lo = authors ? Math.min(...scores) : min
                        const hi = authors ? Math.max(...scores) : max
                        const fraction = hi === lo ? 0.5 : (value - lo)/(hi - lo)
                        const strength = authors && rule === "linear" ? fraction : 1 - fraction
                        const text = authors ? formatScore(value,rule) : value.toFixed(1)
                        const active = !!selected && a === i && b === j
                        return <td key={j} className="min-w-16">
                            <button aria-label={`${name} ${authors ? "on predictions by" : "and"} ${columns[j]}, ${text}`}
                                className={cn("w-full py-3 rounded-md font-medium hover:ring-2 ring-inset ring-stone-800", active && "ring-2")}
                                aria-pressed={active} onClick={() => select(active ? null : [i,j])}
                                style={{backgroundColor: `hsl(199 68% ${strength > 0.6 ? 58 - strength * 33 : 97 - strength * 50}%)`, color: strength > 0.6 ? "white" : "#0c2635"}}>
                                {text}
                            </button>
                        </td>
                    })}
                </tr>)}</tbody>
            </table>
        </div>
        </>}
        {selected && <>
            <h4 className="font-semibold">{names[a]} {authors ? "on predictions by" : "vs."} {columns[b]} · {authors ? "Bets and outcomes" : "Largest gaps first"}</h4>
            <EventList names={names} rule={rule} items={details()} />
        </>}
    </>
}

function WhatIf({ rows, names, rule }: Data) {
    const { actual, variants } = withoutOne(rows,names,rule)
    if (!variants.length) return <p>Resolve at least two events to see how removing one changes the winner.</p>
    const changes = variants.filter(v => v.changed)
    const counts = names.map(name => ({ name, wins: variants.filter(v => v.winners.includes(name)).length }))
        .sort((a,b) => b.wins - a.wins)
    return <>
        <Intro title="Would one missing question change the winner?">
            We leave out each resolved event in turn and recalculate the standings for this selection. Bars count first places, including ties. This doesn’t change the game.
        </Intro>
        <p><strong>Current first place · {actual.join(", ")}</strong> · {changes.length} of {variants.length} questions affect who comes first.</p>
        <div className="space-y-2">{counts.map(({name,wins}) => (
            <div className="grid grid-cols-[1fr_3fr_4rem] gap-2 items-center" key={name}>
                <span className="break-words">{name}</span><Meter value={100*wins/variants.length} className="bg-teal-600"/>
                <span className="text-right tabular-nums">{wins}/{variants.length}</span>
            </div>
        ))}</div>
        {!!changes.length && <>
            <h4 className="font-semibold">Remove this event → new first place</h4>
            <EventList names={names} rule={rule} items={changes.map(({row,winners}) => ({row,chart:<strong>{winners.join(", ")}</strong>}))} />
        </>}
    </>
}
