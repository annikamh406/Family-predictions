'use client'

import { useMemo, useState } from "react"
import { indexBets, type ResultsProps } from "@/utils/playerStats"
import { ProbabilityCell, ProbabilityKey } from "./ProbabilityCell"
import {
    CATEGORY_LABELS,
    CATEGORY_COLORS,
} from "@/utils/predictions"
import { SentimentLabel } from "./SentimentLabel"
import { cn } from "@/utils/cn"
import { calculateStandings, forecastProbability, formatScore, scoreForecast } from "@/utils/scoring"

export function ResultsSummary({ predictions, bets, scoringRule }: ResultsProps) {
    const forecasts = useMemo(() => indexBets(bets), [bets])
    const [sortMode, setSortMode] = useState<'alpha' | 'avg_bullishness' | 'score'>('score')

    const standings = useMemo(() => calculateStandings(predictions, bets, scoringRule), [predictions, bets, scoringRule])
    const users = standings.map(s => s.username)
    const scoresByUser = new Map(standings.map(standing => [standing.username, standing]))
    const sortedUsers = sortMode === 'alpha' ? [...users].sort()
        : sortMode === 'avg_bullishness' ? [...standings].sort((a, b) => b.bullishness - a.bullishness).map(s => s.username)
        : standings.map(s => s.username)

    return (
        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto rounded-xl border border-stone-200 shadow-sm text-sm">
            <div className="px-4 py-3 border-b border-stone-100 bg-stone-50 sticky left-0 flex flex-wrap items-center justify-between gap-3">
                <ProbabilityKey />
                <span className="text-xs text-stone-500">{scoringRule === 'brier' ? 'Brier score · Lower is better · Default bets: 50%' : 'Old scoring · Higher is better'}</span>
                <select
                    aria-label="Sort results columns"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as 'alpha' | 'avg_bullishness' | 'score')}
                    className="h-8 px-2 rounded-md border border-stone-200 bg-white text-xs text-stone-600"
                >
                    <option value="score">Sort: Score</option>
                    <option value="avg_bullishness">Sort: Average bet</option>
                    <option value="alpha">Sort: A-Z</option>
                </select>
            </div>
            <table className="w-full text-left whitespace-nowrap border-collapse">
                <thead className="text-xs text-stone-500 uppercase bg-stone-50 text-center">
                    <tr>
                        <th className="px-2 md:px-4 py-3 min-w-36 md:min-w-[300px] text-left sticky top-0 left-0 bg-stone-50 z-30 border-b border-r border-stone-200">
                            Prediction
                        </th>
                        {sortedUsers.map(u => (
                            <th key={u} className="px-2 py-3 min-w-[80px] border-b border-stone-100 font-bold text-stone-600 sticky top-0 bg-stone-50 z-20">
                                {u.slice(0, 10)}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="bg-white">
                    {predictions.map(pred => (
                        <tr key={pred.id} className="hover:bg-stone-50/50 border-b border-stone-50 last:border-0">
                            <td className="px-2 md:px-4 py-3 sticky left-0 bg-white z-10 border-r border-stone-100 max-w-36 md:max-w-[400px]">
                                <div className="flex flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-1 md:gap-2">
                                        <span className={cn("text-xs font-semibold",
                                            pred.did_happen === true ? "text-green-700" : pred.did_happen === false ? "text-rose-700" : "text-stone-500"
                                        )}>{pred.did_happen === true ? "✓ Yes" : pred.did_happen === false ? "✗ No" : "Pending"}</span>
                                        <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded uppercase", CATEGORY_COLORS[pred.category])}>
                                            {CATEGORY_LABELS[pred.category]}
                                        </span>
                                        <span className="text-[10px] text-stone-500 font-medium uppercase tracking-wider whitespace-normal break-all">
                                            By {pred.user?.username}
                                        </span>
                                        <SentimentLabel sentiment={pred.sentiment} />
                                    </div>
                                    <span className="whitespace-normal break-words text-xs md:text-sm leading-snug text-stone-800 font-medium">
                                        {pred.description}
                                    </span>
                                </div>
                            </td>

                            {/* User Scores */}
                            {sortedUsers.map(u => {
                                const value = forecasts.get(u)?.get(pred.id)
                                const score = scoreForecast(forecastProbability(value), pred.did_happen, scoringRule)
                                return (
                                    <ProbabilityCell key={u} value={value}>
                                        <div className="text-xs font-mono mt-1">{formatScore(score, scoringRule)}</div>
                                    </ProbabilityCell>
                                )
                            })}
                        </tr>
                    ))}
                    {predictions.length === 0 && (
                        <tr><td colSpan={users.length + 1} className="p-8 text-center text-stone-400">No data found</td></tr>
                    )}
                </tbody>
                {/* Footer with Totals */}
                <tfoot className="bg-stone-50 border-t-2 border-stone-200">
                    <tr>
                        <td className="whitespace-normal px-2 md:px-4 py-4 text-right font-bold text-stone-600 uppercase text-xs tracking-wider sticky left-0 bg-stone-50 z-10 border-r border-stone-200">
                            {scoringRule === 'brier' ? 'Average Brier score' : 'Total Points'}
                        </td>
                        {sortedUsers.map(u => {
                            const totalScore = scoresByUser.get(u)?.score ?? null

                            return (
                                <td key={u} className="px-2 py-4 text-center border-l border-stone-200">
                                    <span className={cn(
                                        "font-bold font-mono text-base",
                                        "text-stone-700"
                                    )}>
                                        {formatScore(totalScore, scoringRule)}
                                    </span>
                                    <div className="text-[10px] text-stone-400">{totalScore === null ? 'Unranked' : `${scoresByUser.get(u)?.resolvedCount} scored`}</div>
                                </td>
                            )
                        })}
                    </tr>
                    <tr>
                        <td className="whitespace-normal px-2 md:px-4 py-3 text-right font-bold text-stone-500 uppercase text-[10px] tracking-wider sticky left-0 bg-stone-50 z-10 border-r border-stone-200">
                            Avg bet (bullishness)
                        </td>
                        {sortedUsers.map(u => {
                            const avg = Math.round(scoresByUser.get(u)!.bullishness)
                            return (
                                <td key={u} className="px-2 py-3 text-center border-l border-stone-200">
                                    <span className="font-mono text-xs text-stone-600 bg-stone-200 px-1.5 py-0.5 rounded">
                                        {avg}%
                                    </span>
                                </td>
                            )
                        })}
                    </tr>
                </tfoot>
            </table>
        </div>
    )
}
