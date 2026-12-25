import { CATEGORY_LABELS, CATEGORY_ORDER, type PredictionCategory } from "./predictions.ts"

export const EXTRA_LIMIT = 2

export type Forecast = { category: PredictionCategory; description: string }
export type SavedForecast = Forecast & { id: string }
export type ForecastField = Forecast & { key: string; extra: boolean }

// The first saved row in each category fills the required slot. Keep every
// subsequent row separate, including rows with identical wording.
export function forecastFields(rows: SavedForecast[]): ForecastField[] {
    return CATEGORY_ORDER.flatMap(category => {
        const group = rows.filter(row => row.category === category)
        if (!group.length) return [{ category, description: "", key: category, extra: false }]
        return group.map(({ id, description }, index) => ({ category, description, key: id, extra: index > 0 }))
    })
}

export function addExtra(fields: ForecastField[], category: PredictionCategory, key: string) {
    if (fields.filter(field => field.extra).length >= EXTRA_LIMIT) return fields
    return [...fields, { key, category, description: "", extra: true }]
}

export function forecastProgress(rows: Forecast[]) {
    const filled = rows.filter(row => row.description.trim())
    const missing = CATEGORY_ORDER.filter(category => !filled.some(row => row.category === category))
    const extras = filled.length - (CATEGORY_ORDER.length - missing.length)
    return { missing, extras, count: filled.length }
}

// Reserve room for each category even if both extras are added first.
export function canInsertForecast(rows: Forecast[], next: Forecast) {
    const categories = new Set([...rows.map(row => row.category), next.category])
    return Boolean(next.description.trim()) && rows.length + 1 - categories.size <= EXTRA_LIMIT
}

export type FamilyForecast = Forecast & { user_id: string; user: { username: string } | null }

// Only authors participate in forecasting. Family accounts can also be inactive,
// betting-only players or bots. Drafts may be incomplete until the phase changes.
export function forecastProblems(rows: FamilyForecast[]): string[] {
    if (!rows.length) return ["No one has made predictions yet."]
    const authors = new Map<string, FamilyForecast[]>()
    for (const row of rows) {
        const group = authors.get(row.user_id) ?? []
        group.push(row)
        authors.set(row.user_id, group)
    }
    const problems: string[] = []
    for (const group of authors.values()) {
        const name = group[0].user?.username ?? "Unknown player"
        const { missing, extras, count } = forecastProgress(group)
        if (missing.length) problems.push(`${name} still needs ${missing.map(c => CATEGORY_LABELS[c]).join(", ")}.`)
        if (extras > EXTRA_LIMIT) problems.push(`${name} has more than two extra predictions.`)
        if (count !== group.length) problems.push(`${name} has a blank prediction.`)
    }
    return problems
}

// Serialize writes so a second edit (or a removal) made while the first insert
// is in flight uses the returned prediction ID rather than inserting again.
export function forecastQueue(rows: SavedForecast[], write: (row: SavedForecast | undefined, next: Forecast | null) => Promise<SavedForecast | undefined>) {
    const saved = new Map(rows.map(row => [row.id, row]))
    let tail = Promise.resolve()
    return {
        get: (key: string) => saved.get(key),
        save(key: string, next: Forecast | null) {
            const task = tail.then(async () => {
                const result = await write(saved.get(key), next)
                if (result) saved.set(key, result)
                else saved.delete(key)
            })
            tail = task.catch(() => {})
            return task
        },
        idle: () => tail,
    }
}
