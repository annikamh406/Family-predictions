import { supabase } from "./supabase"
import { canInsertForecast, type Forecast, type SavedForecast } from "./forecasts"

export type ForecastScope = { year: number; familyId: string; userId: string }

function myForecasts({ year, familyId, userId }: ForecastScope) {
    return supabase.from('predictions').select('id, category, description')
        .eq('year', year).eq('family_id', familyId).eq('user_id', userId)
        .order('created_at').order('id')
}

export async function readForecasts(scope: ForecastScope): Promise<SavedForecast[]> {
    const { data, error } = await myForecasts(scope)
    if (error) throw error
    return data
}

// Tabs sharing the same login must not claim the last extra slot simultaneously.
export async function writeForecast(scope: ForecastScope, original: SavedForecast | undefined, next: Forecast | null) {
    const write = () => persist(scope, original, next)
    if (!navigator.locks) return write()
    return navigator.locks.request(['forecasts', scope.familyId, scope.year, scope.userId].join('/'), write)
}

async function persist(scope: ForecastScope, original: SavedForecast | undefined, next: Forecast | null) {
    const { year, familyId, userId } = scope
    if (!original && !next) return
    if (next && !next.description.trim()) throw new Error("Enter a prediction first.")
    if (original && original.description === next?.description) return original

    const { data: game, error } = await supabase.from("game_years").select("status")
        .eq("family_id", familyId).eq("year", year).single()
    if (error) throw error
    if (game.status !== "forecasting") throw new Error("Forecasting has closed.")

    const rows = await readForecasts(scope)
    if (!original && next) {
        if (!canInsertForecast(rows, next)) {
            throw new Error("Extra slots are full. Reload to see your saved predictions.")
        }
        const { data, error } = await supabase.from('predictions').insert({
            year, family_id: familyId, user_id: userId, ...next
        }).select('id, category, description').single()
        if (error) throw error
        return data as SavedForecast
    }
    if (!original) return
    const current = rows.find(row => row.id === original.id)
    if (!current || current.description !== original.description) {
        throw new Error("This prediction changed elsewhere. Reload to see the latest version.")
    }

    // Changing one prediction invalidates bets on that ID only.
    const { error: betError } = await supabase.from('bets').delete().eq('prediction_id', original.id)
    if (betError) throw betError
    const query = next
        ? supabase.from('predictions').update({ description: next.description })
        : supabase.from('predictions').delete()
    const { data, error: changeError } = await query.eq('id', original.id)
        .eq('year', year).eq('family_id', familyId).eq('user_id', userId)
        .select('id, category, description').single()
    if (changeError) throw changeError
    return next ? data as SavedForecast : undefined
}
