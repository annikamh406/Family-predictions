import { supabase } from "./supabase"
import { labelPrefix, withLabels } from "./sentiment"

export async function loadLabels<T extends { id: string; description: string }>(
    familyId: string, year: number, questions: T[]
) {
    const { data, error } = await supabase.from("app_settings")
        .select("key,value").like("key", labelPrefix(familyId, year) + "%")
    return { questions: withLabels(familyId, year, questions, data ?? []), error }
}
