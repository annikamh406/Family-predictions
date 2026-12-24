import { CATEGORY_ORDER, type PredictionCategory } from "./predictions.ts"
import { calculateStandings, forecastProbability, isValidProbability, rankStandings, scoreForecast, type ScoringRule } from "./scoring.ts"
import type { Sentiment } from "./sentiment"

export type Prediction = {
    id: string
    description: string
    category: PredictionCategory
    did_happen: boolean | null
    user: { username: string } | null
    sentiment?: Sentiment
}

export type Bet = {
    prediction_id: string
    probability: number
    user: { username: string } | null
}

export type ResultsProps = {
    predictions: Prediction[]
    bets: Bet[]
    scoringRule: ScoringRule
}

export function indexBets(bets: Bet[]) {
    const forecasts = new Map<string, Map<string, number>>()
    for (const bet of bets) {
        const name = bet.user?.username
        if (!name || !isValidProbability(bet.probability)) continue
        if (!forecasts.has(name)) forecasts.set(name, new Map())
        forecasts.get(name)!.set(bet.prediction_id, bet.probability)
    }
    return forecasts
}

function average(values: number[]) {
    return values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null
}

export const sentiments = ['positive', 'negative', 'neutral'] as const

function summarizeBets(questions: Prediction[], byId: Map<string, number> | undefined, rule: ScoringRule) {
    const items = questions.map(prediction => {
        const value = byId?.get(prediction.id)
        const probability = forecastProbability(value)
        const score = byId ? scoreForecast(probability, prediction.did_happen, rule) : null
        return { prediction, probability, isDefault: value === undefined, score }
    })
    const scores = items.flatMap(i => i.score === null ? [] : [i.score])
    return {
        items,
        mean: average(items.map(i => i.probability)),
        score: rule === 'linear' && scores.length ? scores.reduce((a, b) => a + b) : average(scores),
        happened: questions.filter(p => p.did_happen === true).length,
        resolved: questions.filter(p => p.did_happen !== null).length,
    }
}

// Input bets are restricted to humans by the caller.
export function playerStats({ predictions, bets, scoringRule }: ResultsProps) {
    const ids = new Set(predictions.map(p => p.id))
    const forecasts = indexBets(bets.filter(b => ids.has(b.prediction_id)))
    const players = calculateStandings(predictions, bets, scoringRule).filter(s => s.submittedCount > 0)
    const categories = CATEGORY_ORDER.map(category => {
        const questions = predictions.filter(p => p.category === category)
        const entries = calculateStandings(questions, bets, scoringRule).filter(s => s.submittedCount > 0)
        const winners = rankStandings(entries, scoringRule).filter(s => s.rank === 1)
        return { category, winners, resolved: questions.filter(p => p.did_happen !== null).length, total: questions.length }
    })

    const groups = sentiments.map(sentiment => ({
        sentiment, questions: predictions.filter(p => p.sentiment === sentiment),
    }))
    const people = players.map(({ username, bullishness }) => {
        const others = players.filter(other => other.username !== username)
        const byId = forecasts.get(username)!
        const bins = Array<number>(10).fill(0)
        let bold = 0
        const favorable: number[] = []
        const solo: Prediction[] = []
        for (const p of predictions) {
            const probability = forecastProbability(byId.get(p.id))
            bins[Math.min(9, Math.floor(probability / 10))]++
            if (probability <= 10 || probability >= 90) bold++
            if (p.sentiment === 'positive') favorable.push(probability)
            if (p.sentiment === 'negative') favorable.push(100 - probability)

            if (p.did_happen === null || probability === 50 || (probability > 50) !== p.did_happen) continue
            if (others.length && others.every(other => {
                const value = forecastProbability(forecasts.get(other.username)?.get(p.id))
                return value !== 50 && (value > 50) !== p.did_happen
            })) solo.push(p)
        }
        const bySentiment = groups.map(({ sentiment, questions }) => ({
            sentiment, ...summarizeBets(questions, byId, scoringRule),
        }))
        return { username, bullishness, bins, bold, optimism: average(favorable), solo, bySentiment }
    })

    const authors = [...new Set(predictions.map(p => p.user?.username).filter((name): name is string => !!name))].sort()
    const own = authors.map(username => {
        const byId = forecasts.get(username)
        const questions = predictions.filter(p => p.user?.username === username)
        const cells = CATEGORY_ORDER.map(category => ({
            category, ...summarizeBets(questions.filter(p => p.category === category), byId, scoringRule),
        }))
        return { username, cells, hasBets: !!byId }
    })
    const sentimentGroups = groups.map(({ sentiment, questions }, index) => ({
        sentiment,
        total: questions.length,
        resolved: questions.filter(p => p.did_happen !== null).length,
        mean: average(people.flatMap(person => person.bySentiment[index].mean ?? [])),
    }))
    return { categories, people, own, sentimentGroups }
}
