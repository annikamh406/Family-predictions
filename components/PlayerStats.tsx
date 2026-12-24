import { Fragment, useMemo, useState } from "react"
import { Trophy } from "lucide-react"
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/utils/predictions"
import { playerStats, type ResultsProps } from "@/utils/playerStats"
import { formatScore } from "@/utils/scoring"
import { ProbabilityKey, probabilityColor } from "./ProbabilityCell"
import { cn } from "@/utils/cn"

const panel = "rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden"
const header = "px-4 pt-4 pb-3 space-y-1"
const heading = "text-lg font-bold text-stone-800"
const note = "text-sm text-stone-600"
const nameCell = "sticky left-0 z-10 bg-white px-3 py-3 text-left font-semibold text-stone-800 min-w-20 max-w-32 break-words"
const tableHead = "bg-stone-50 text-xs text-stone-600 [&_th]:px-3 [&_th]:py-2"
const number = (n: number) => `${Number(n.toFixed(1))}%`

function Distribution({ bins, peak }: { bins: number[]; peak: number }) {
    return (
        <div className="flex h-9 min-w-28 items-end gap-0.5 border-b border-stone-300" role="img"
            aria-label={`Bet counts by ten-point interval from 0 to 100 percent: ${bins.join(", ")}`}>
            {bins.map((count, index) => (
                <div key={index} className="flex h-full flex-1 items-end"
                    title={`${index * 10}–${index === 9 ? 100 : index * 10 + 9}% · ${count} bets`}>
                    <div className="w-full rounded-t-sm bg-sky-700" style={{height: `${count / peak * 100}%`}} />
                </div>
            ))}
        </div>
    )
}

export function PlayerStats({ predictions, bets, scoringRule }: ResultsProps) {
    const { people, categories, own, sentimentGroups } = useMemo(() =>
        playerStats({ predictions, bets, scoringRule }), [predictions, bets, scoringRule])
    const [sort, setSort] = useState("bullishness")
    const [selection, setSelection] = useState<{ name: string; index: number } | null>(null)
    const selected = own.find(row => row.username === selection?.name)
    const cell = selected?.cells[selection?.index ?? -1]
    const labeled = sentimentGroups.reduce((sum, group) => sum + group.total, 0)
    const showOptimism = sentimentGroups.some(group => group.sentiment !== "neutral" && group.total > 0)
    const peak = Math.max(1, ...people.flatMap(person => person.bins))
    const sorted = [...people].sort((a,b) => {
        if (sort === "solo") return b.solo.length - a.solo.length
        if (sort === "bold") return b.bold - a.bold
        if (sort === "optimism") return (b.optimism ?? 0) - (a.optimism ?? 0)
        if (sort === "name") return a.username.localeCompare(b.username)
        return b.bullishness - a.bullishness
    })
    const rule = scoringRule === "brier" ? "Average Brier score, lowest wins." : "Total points, highest wins."

    return (
        <div className="space-y-6">
            <section className={panel}>
                <div className={header}>
                    <div className="flex flex-wrap gap-2 items-center justify-between">
                        <h3 className={heading}>Betting styles</h3>
                        {people.length > 0 && <select value={sort} aria-label="Sort betting styles"
                            className="rounded-md border border-stone-200 p-1.5 text-sm" onChange={e => setSort(e.target.value)}>
                            <option value="bullishness">Most bullish</option>
                            {showOptimism && <option value="optimism">Most optimistic</option>}
                            <option value="bold">Most bold bets</option>
                            <option value="solo">Most solo calls</option>
                            <option value="name">Name A–Z</option>
                        </select>}
                    </div>
                    <p className={note}><strong>Bullishness</strong> is your average bet across all events, whether you wanted them to happen or not.</p>
                    {showOptimism && <>
                        <p className={note}><strong>Optimism</strong> averages the chances you gave positive events of happening and negative events of being avoided. It skips neutral and unlabeled events.</p>
                        <p className={note}>If you bet 80% on a recession, that’s <strong>80% toward bullishness</strong> and <strong>20% toward optimism</strong> (the chance of avoiding it).</p>
                    </>}
                </div>
                {people.length ? <>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-center tabular-nums">
                            <thead className={tableHead}>
                                <tr>
                                    <th className="sticky left-0 z-10 bg-stone-50 text-left">Player</th>
                                    <th>Bullishness<div className="font-normal">Event happens</div></th>
                                    {showOptimism && <th>Optimism<div className="font-normal">Favorable outcome</div></th>}
                                    <th>Distribution<div className="flex justify-between font-normal"><span>0%</span><span>50%</span><span>100%</span></div></th>
                                    <th>Bold bets</th><th>Solo calls</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100">
                                {sorted.map(person => (
                                    <tr key={person.username}>
                                        <th scope="row" className={nameCell}>{person.username}</th>
                                        <td className="font-semibold">{number(person.bullishness)}</td>
                                        {showOptimism && <td>{person.optimism === null ? "—" : number(person.optimism)}</td>}
                                        <td className="px-3"><Distribution bins={person.bins} peak={peak} /></td>
                                        <td>{person.bold}</td><td>{person.solo.length}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="border-t border-stone-100 px-4 py-3 text-xs text-stone-600 space-y-1">
                        <p>Human players only. Each bar covers 10 percentage points. Missing bets count as 50%.</p>
                        <p><strong>Bold bets</strong> are 10% or below, or 90% or above. A <strong>solo call</strong> means you were right and everyone else picked the opposite side.</p>
                        {people.some(p => p.solo.length > 0) && (
                            <details className="pt-1 text-sm">
                                <summary className="cursor-pointer font-semibold">See solo calls</summary>
                                {sorted.map(person => person.solo.map(p => (
                                    <p className="pt-2" key={p.id}><strong>{person.username}</strong> · {p.did_happen ? "Yes" : "No"} · {p.description}</p>
                                )))}
                            </details>
                        )}
                    </div>
                </> : <p className="px-4 pb-4 text-sm">No bets submitted yet.</p>}
            </section>

            {labeled > 0 && people.length > 0 && (
                <SentimentBreakdown people={sorted} groups={sentimentGroups} scoringRule={scoringRule}
                    unlabeled={predictions.length - labeled} />
            )}

            <section className={panel}>
                <div className={header}>
                    <h3 className={heading}>Winners by likelihood</h3>
                    <p className={note}>{rule} Human players need a bet in the category. Ties share first place.</p>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 border-t border-stone-100">
                    {categories.map(({ category, winners, resolved, total }) => (
                        <div key={category} className="p-3 border-r border-b border-stone-100 space-y-1">
                            <h4 className="font-semibold text-sm">{CATEGORY_LABELS[category]}</h4>
                            <p className="text-xs text-stone-500">{resolved} of {total} resolved</p>
                            {winners.length > 0 ? <>
                                <div className="flex items-start gap-1 pt-2">
                                    <Trophy className="size-4 text-amber-600 shrink-0 mt-1" aria-hidden />
                                    <span className="font-bold break-words min-w-0">{winners.map(w => w.username).join(", ")}</span>
                                </div>
                                <div className="font-mono text-sm">{formatScore(winners[0].score, scoringRule)}</div>
                            </> : <div className="pt-2 text-sm text-stone-500">{!total ? "No predictions" : resolved ? "No bets" : "Pending"}</div>}
                        </div>
                    ))}
                </div>
            </section>

            <section className={panel}>
                <div className={header}>
                    <h3 className={heading}>Your own predictions</h3>
                    <p className={note}>Each cell shows the author’s own bet, outcome and {scoringRule === "brier" ? "Brier score" : "points"}. Select a cell to read the prediction.</p>
                    <ProbabilityKey />
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-center text-sm tabular-nums">
                        <thead className={tableHead}>
                            <tr><th className="sticky left-0 bg-stone-50 z-10 text-left">Author</th>
                                {CATEGORY_ORDER.map(c => <th key={c}>{CATEGORY_LABELS[c]}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {own.map(({ username, cells, hasBets }) => (
                                <tr key={username} className="border-t border-stone-100">
                                    <th scope="row" className={nameCell}>{username}</th>
                                    {cells.map((c, index) => {
                                        const item = c.items[0]
                                        const active = c === cell
                                        const outcome = item?.prediction.did_happen
                                        return (
                                            <td key={c.category} className="p-0.5 min-w-24">
                                                {!item ? "—" : <button type="button" aria-pressed={active}
                                                    title={`${username}, ${CATEGORY_LABELS[c.category]}, show prediction details`}
                                                    onClick={() => setSelection(active ? null : { name: username, index })}
                                                    style={{ backgroundColor: hasBets && c.items.length === 1 ? probabilityColor(item.probability) : undefined }}
                                                    className={cn("rounded-md cursor-pointer w-full p-2 text-stone-900 hover:ring-1 ring-inset ring-stone-500",
                                                        active && "ring-2 ring-stone-900")}>
                                                    <div className="font-semibold">{c.items.length > 1 ? `${c.happened}/${c.resolved} happened` :
                                                        !hasBets ? "No bets" : `${item.probability}%${item.isDefault ? "*" : ""}`}</div>
                                                    <div className="text-xs">{c.items.length > 1 ? formatScore(c.score, scoringRule) :
                                                        outcome === null ? "Pending" : outcome ? "✓ Happened" : "✗ Didn’t"}</div>
                                                    {c.items.length === 1 && item.score !== null && (
                                                        <div className="text-xs mt-1 font-mono">{formatScore(item.score, scoringRule)}</div>
                                                    )}
                                                </button>}
                                            </td>
                                        )
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="px-4 py-3 border-t border-stone-100 text-sm space-y-2" aria-live="polite">
                    {selected && cell && <>
                        <h4 className="font-bold">{selected.username} · {CATEGORY_LABELS[cell.category]}</h4>
                        {cell.items.map(({ prediction, score, probability, isDefault }) => (
                            <div key={prediction.id}>
                                <p>{prediction.description}</p>
                                <p className="text-stone-600">{prediction.did_happen === null ? "Pending" : prediction.did_happen ? "Happened" : "Didn’t happen"}
                                    {selected.hasBets ? ` · ${probability}%${isDefault ? " default" : ""}` : " · No bets"}
                                    {score !== null && ` · ${scoringRule === "brier" ? "Brier score" : "Points"} ${formatScore(score, scoringRule)}`}</p>
                            </div>
                        ))}
                    </>}
                    <p className="text-xs text-stone-500">* Default bet · A dash means no prediction.</p>
                </div>
            </section>
        </div>
    )
}

type Stats = ReturnType<typeof playerStats>

function SentimentBreakdown({ people, groups, scoringRule, unlabeled }: {
    people: Stats["people"]
    groups: Stats["sentimentGroups"]
    scoringRule: ResultsProps["scoringRule"]
    unlabeled: number
}) {
    const [scores, setScores] = useState(false)
    const [selection, setSelection] = useState<{ username: string; index: number } | null>(null)
    const scoreLabel = scoringRule === "brier" ? "Brier score" : "Total points"
    return (
        <section className={panel}>
            <div className={header}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={heading}>Bets by sentiment</h3>
                    <div className="flex rounded-lg bg-stone-100 p-1 text-sm">
                        {["Average bet", scoreLabel].map((label, i) => (
                            <button key={label} type="button" aria-pressed={scores === (i === 1)}
                                className="rounded-md px-3 py-1 aria-pressed:bg-white aria-pressed:shadow-sm"
                                onClick={() => setScores(i === 1)}>{label}</button>
                        ))}
                    </div>
                </div>
                <p className={note}>Positive events are ones the family would welcome. Negative events are ones we’d want to avoid. Neutral events are mixed or have no clear preference.</p>
                <p className={note}>{scores
                    ? scoringRule === "brier" ? "Each score averages the squared errors for resolved events in that group. Lower is better."
                        : "Points add up across resolved events. Higher is better. Compare players within each column."
                    : "Each column shows the average bet that the events would happen. A higher number under Negative means the player expected more bad news."}</p>
                <p className="text-xs text-stone-600">Select a cell to see the individual bets. Missing bets count as 50%.
                    {unlabeled > 0 && ` Excludes ${unlabeled} unlabeled ${unlabeled === 1 ? "event" : "events"}.`}</p>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[260px] table-fixed text-center text-xs sm:text-sm tabular-nums">
                    <thead className="bg-stone-50 text-stone-700">
                        <tr>
                            <th scope="col" className="text-left pl-2 sm:pl-3">Player</th>
                            {groups.map(g => (
                                <th key={g.sentiment} scope="col" className="py-2">
                                    <div className="capitalize">{g.sentiment}</div>
                                    <div className="text-xs font-normal">{scores ? `${g.resolved} resolved` : `${g.total} ${g.total === 1 ? "event" : "events"}`}</div>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                        {people.map(({ username, bySentiment }) => {
                            const detail = selection?.username === username ? bySentiment[selection.index] : null
                            return (
                                <Fragment key={username}>
                                    <tr>
                                        <th scope="row" className="px-2 sm:px-3 py-2 text-left break-words">{username}</th>
                                        {bySentiment.map((group, index) => (
                                            <td key={group.sentiment} className="p-0.5">
                                                {group.mean === null ? "—" :
                                                    <button type="button" aria-expanded={detail === group}
                                                        aria-label={`${username}, ${group.sentiment} events, ${scores ? formatScore(group.score, scoringRule) : number(group.mean)}`}
                                                        onClick={() => setSelection(detail === group ? null : { username, index })}
                                                        className="w-full rounded-md px-1 py-2.5 font-semibold hover:ring-1 ring-inset ring-stone-500 aria-expanded:ring-2 aria-expanded:ring-stone-900"
                                                        style={{ backgroundColor: scores ? undefined : probabilityColor(group.mean) }}>
                                                        {scores ? formatScore(group.score, scoringRule) : number(group.mean)}
                                                    </button>}
                                            </td>
                                        ))}
                                    </tr>
                                    {detail && (
                                        <tr>
                                            <td colSpan={4} className="bg-stone-50 text-left px-3 py-2">
                                                <div className="flex justify-between items-center gap-2">
                                                    <strong>{username} · {detail.sentiment} events</strong>
                                                    <button type="button" className="underline p-1" onClick={() => setSelection(null)}>Close</button>
                                                </div>
                                                <ul className="divide-y divide-stone-200">
                                                    {detail.items.map(({ prediction, isDefault, probability, score }) => (
                                                        <li key={prediction.id} className="flex items-start gap-3 py-2">
                                                            <span className="w-14 shrink-0 text-center py-1 rounded font-semibold" style={{ backgroundColor: probabilityColor(probability) }}>
                                                                {probability}%{isDefault && <span className="block text-xs font-normal">default</span>}
                                                            </span>
                                                            <div>{prediction.description}
                                                                <div className="text-xs text-stone-600">{prediction.did_happen === null ? "Pending" : prediction.did_happen ? "Happened" : "Didn’t happen"}
                                                                    {score !== null && ` · ${scoringRule === "brier" ? "Brier score" : "Points"} ${formatScore(score, scoringRule)}`}</div>
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            )
                        })}
                    </tbody>
                    {!scores && <tfoot className="border-t border-stone-200 font-semibold bg-stone-50">
                        <tr><th scope="row" className="text-left px-2 sm:px-3 py-2">Family average</th>
                            {groups.map(g => <td key={g.sentiment}>{g.mean === null ? "—" : number(g.mean)}</td>)}
                        </tr>
                    </tfoot>}
                </table>
            </div>
        </section>
    )
}
