import { supabase } from "@/utils/supabase"
import { labelKey, labels } from "@/utils/sentiment"

const fail = (error: string, status: number) => Response.json({ error }, { status })

// Rebuild keys from the family's actual predictions. Never accept arbitrary settings keys.
export async function POST(request: Request) {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("Expected JSON.", 415)
    const body = await request.json().catch(() => null)
    const { familyId, year, pin, edits } = body ?? {}
    if (typeof familyId !== "string" || !Number.isInteger(year) || typeof pin !== "string" || !pin ||
        !Array.isArray(edits) || !edits.length || edits.length > 1000 ||
        edits.some(e => typeof e?.id !== "string" || !labels.includes(e.label))) {
        return fail("Invalid label changes.", 400)
    }
    const { data: family, error } = await supabase.from("families").select("pin").eq("id", familyId).maybeSingle()
    if (error) return fail("Could not check the family PIN.", 503)
    if (!family || pin !== family.pin) return fail("Incorrect family PIN.", 403)

    const { data, error: readError } = await supabase.from("predictions").select("id,description")
        .eq("family_id", familyId).eq("year", year).in("id", edits.map(e => e.id))
    if (readError || !data) return fail("Could not check the predictions.", 503)
    const keys = new Map(data.map(question => [question.id, labelKey(familyId, year, question)]))
    if (keys.size !== edits.length || edits.some(e => !keys.has(e.id) || keys.get(e.id) !== e.key)) {
        return fail("A prediction changed. Reload the year before saving.", 409)
    }
    const rows = edits.map(e => ({ key: keys.get(e.id), value: e.label }))
    const { data: saved, error: saveError } = await supabase.from("app_settings")
        .upsert(rows, { onConflict: "key" }).select("key")
    if (saveError || saved?.length !== rows.length) return fail("Could not save labels. Please try again.", 503)
    return Response.json({ saved: rows.length })
}
