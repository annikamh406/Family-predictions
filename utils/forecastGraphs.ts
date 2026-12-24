import { indexBets, type ResultsProps, type Prediction } from "./playerStats.ts"
import { forecastProbability, scoreForecast, type ScoringRule } from "./scoring.ts"

export function mean(values: number[]) {
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

export type EventRow = {
    prediction: Prediction
    bets: number[]
    defaults: boolean[]
    consensus: number
    spread: number
    surprise: number | null
}

// Establish the player list for the whole year before narrowing to a group of questions.
export function buildForecasts(predictions: Prediction[], bets: ResultsProps["bets"]) {
    const ids = new Set(predictions.map(p => p.id))
    const index = indexBets(bets.filter(b => ids.has(b.prediction_id)))
    const names = [...index.keys()].sort((a,b) => a.localeCompare(b))
    const rows: EventRow[] = names.length ? predictions.map(prediction => {
        const raw = names.map(name => index.get(name)?.get(prediction.id))
        const bets = raw.map(forecastProbability)
        const consensus = mean(bets)!
        const spread = Math.sqrt(mean(bets.map(n => (n - consensus) ** 2))!)
        return {
            prediction, bets, defaults: raw.map(v => v === undefined), consensus, spread,
            surprise: prediction.did_happen === null ? null : prediction.did_happen ? 100 - consensus : consensus,
        }
    }) : []
    return { names, rows }
}

// Append saved bot bets for comparisons without changing the family statistics.
export function withBotBets(family: ReturnType<typeof buildForecasts>, botBets: ResultsProps["bets"]) {
    const bots = buildForecasts(family.rows.map(row => row.prediction), botBets)
    if (!bots.names.length) return family
    return {
        names: [...family.names, ...bots.names],
        rows: family.rows.map((row, i) => ({
            ...row,
            bets: [...row.bets, ...bots.rows[i].bets],
            defaults: [...row.defaults, ...bots.rows[i].defaults],
        })),
    }
}

// -1 is the equally weighted family forecast, including the selected player.
export function betFor(row: EventRow, player: number) {
    return player === -1 ? row.consensus : row.bets[player]
}

export function calibration(rows: EventRow[], player: number, width: 10 | 20) {
    const bins = Array.from({length: 100 / width}, () => [] as EventRow[])
    for (const row of rows) {
        if (row.prediction.did_happen === null) continue
        bins[Math.min(bins.length - 1, Math.floor(betFor(row, player) / width))].push(row)
    }
    return bins.map((events, i) => {
        const yes = events.filter(row => row.prediction.did_happen).length
        return {
            events, yes, start: i * width, end: (i + 1) * width,
            expected: mean(events.map(row => betFor(row, player))),
            actual: events.length ? yes / events.length * 100 : null,
        }
    })
}

export function pairGaps(rows: EventRow[], first: number, second: number) {
    return rows.map(row => ({ row, gap: Math.abs(betFor(row, first) - betFor(row, second)) }))
        .sort((a,b) => b.gap - a.gap)
}

export function eventScore(row: EventRow, player: number, rule: ScoringRule) {
    return scoreForecast(betFor(row, player), row.prediction.did_happen, rule)
}

export function totalScore(rows: EventRow[], player: number, rule: ScoringRule) {
    const scores = rows.flatMap(row => eventScore(row, player, rule) ?? [])
    if (rule === "linear" && scores.length) return scores.reduce((a,b) => a+b, 0)
    return mean(scores)
}

export function duel(rows: EventRow[], first: number, second: number, rule: ScoringRule) {
    return rows.filter(row => row.prediction.did_happen !== null).map(row => {
        const a = eventScore(row, first, rule)!
        const b = eventScore(row, second, rule)!
        const difference = rule === "brier" ? b - a : a - b
        return { row, advantage: Math.abs(difference) < 1e-12 ? 0 : difference }
    }).sort((a,b) => Math.abs(b.advantage) - Math.abs(a.advantage))
}

export function withoutOne(rows: EventRow[], names: string[], rule: ScoringRule) {
    const settled = rows.filter(row => row.prediction.did_happen !== null)
    const totals = names.map((_, player) => settled.reduce((sum, row) => sum + eventScore(row, player, rule)!, 0))
    function leaders(remove?: EventRow) {
        const losses = totals.map((sum, i) => (sum - (remove ? eventScore(remove, i, rule)! : 0)) * (rule === "brier" ? 1 : -1))
        const best = Math.min(...losses)
        return names.filter((_, i) => Math.abs(losses[i] - best) < 1e-12)
    }
    const actual = leaders()
    const variants = settled.length < 2 ? [] : settled.map(row => {
        const winners = leaders(row)
        return { row, winners, changed: winners.length !== actual.length || winners.some((name,i) => name !== actual[i]) }
    })
    return { actual, variants }
}
