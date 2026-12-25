'use client'

import { useEffect, useState } from "react"
import { supabase } from "@/utils/supabase"
import { Loader2 } from "lucide-react"
import {
    CATEGORY_LABELS,
    CATEGORY_ORDER,
    CATEGORY_BG_COLORS,
    PredictionCategory
} from "@/utils/predictions"
import { cn } from "@/utils/cn"

type PredictionRow = {
    id: string
    user: { username: string } | null
    category: PredictionCategory
    description: string
}

export function ForecastingSummary({ year, familyId }: { year: number; familyId: string }) {
    const [data, setData] = useState<Map<string, PredictionRow[]>>(new Map())
    const [loading, setLoading] = useState(true)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let active = true
        async function load() {
            const { data: preds, error } = await supabase.from('predictions')
                .select('id, category, description, user:users(username)')
                .eq('year', year).eq('family_id', familyId)
                .order('created_at').order('id')
                .overrideTypes<PredictionRow[], { merge: false }>()
            if (!active) return
            const rows = new Map<string, PredictionRow[]>()
            for (const p of preds ?? []) {
                const name = p.user?.username ?? "Unknown player"
                rows.set(name, [...(rows.get(name) ?? []), p])
            }
            setData(rows)
            setFailed(Boolean(error))
            setLoading(false)
        }
        load()
        return () => { active = false }
    }, [year, familyId])

    if (failed) return <p role="alert">Couldn’t load the family’s predictions.</p>
    const users = Array.from(data.keys()).sort()
    if (loading) return <div className="p-12 flex justify-center"><Loader2 className="animate-spin text-stone-300" /></div>

    return (
        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto rounded-xl border border-stone-200 shadow-sm">
            <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="text-xs text-stone-500 uppercase bg-stone-50 border-b border-stone-200">
                    <tr>
                        <th className="px-6 py-4 font-bold sticky top-0 md:left-0 md:sticky bg-stone-50 z-20">Participant</th>
                        {CATEGORY_ORDER.map(cat => (
                            <th key={cat} className={cn("px-6 py-4 min-w-[300px] sticky top-0 z-10", CATEGORY_BG_COLORS[cat])}>
                                {CATEGORY_LABELS[cat]}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 bg-white">
                    {users.map(username => (
                        <tr key={username} className="hover:bg-stone-50/50">
                            <td className="px-6 py-4 font-medium text-stone-900 md:sticky md:left-0 bg-white border-r border-stone-100 md:z-10">
                                {username}
                            </td>
                            {CATEGORY_ORDER.map(cat => {
                                const predictions = data.get(username)?.filter(p => p.category === cat) ?? []
                                return (
                                    <td key={cat} className="px-6 py-4 whitespace-normal min-w-[300px] align-top">
                                        {predictions.length ? (
                                            <ol className={cn("text-stone-700 leading-snug space-y-3 break-words", predictions.length > 1 && "list-decimal pl-4")}>
                                                {predictions.map(p => <li key={p.id}>{p.description}</li>)}
                                            </ol>
                                        ) : (
                                            <span className="text-stone-400 italic text-xs">No prediction</span>
                                        )}
                                    </td>
                                )
                            })}
                        </tr>
                    ))}
                    {users.length === 0 && (
                        <tr>
                            <td colSpan={5} className="px-6 py-12 text-center text-stone-400">
                                No forecasts submitted yet.
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    )
}
