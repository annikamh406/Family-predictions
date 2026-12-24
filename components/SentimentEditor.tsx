import { useState } from "react"
import { labels, type Label, type LabelChanges } from "@/utils/sentiment"
import { CATEGORY_LABELS } from "@/utils/predictions"
import type { Prediction } from "@/utils/playerStats"
import { cn } from "@/utils/cn"

const colors = {
    positive: "bg-teal-50 text-teal-900 border-teal-200",
    negative: "bg-orange-50 text-orange-900 border-orange-200",
    neutral: "bg-stone-100 text-stone-800 border-stone-200",
    unlabeled: "bg-white text-stone-600 border-stone-300",
}

export function SentimentEditor({ predictions, changes, canSave, saving, onEdit, onSave, onReset, message }: {
    predictions: Prediction[]
    changes: LabelChanges
    canSave: boolean
    saving: boolean
    onEdit: (id: string, value: Label) => void
    onSave: (pin: string) => void
    onReset: () => void
    message: string
}) {
    const [filter, setFilter] = useState<Label | "all">("all")
    const [search, setSearch] = useState("")
    const [pin, setPin] = useState("")
    const count = Object.keys(changes).length
    const shown = predictions.filter(p => (filter === "all" || (p.sentiment ?? "unlabeled") === filter)
        && [p.description, p.user?.username].some(text => text?.toLowerCase().includes(search.trim().toLowerCase())))

    return (
        <section className="rounded-2xl border border-stone-200 bg-white text-sm">
            <div className="p-4 space-y-3">
                <h3 className="text-lg font-bold">Sentiment labels</h3>
                <p>How would the family feel if the event happened? Positive means welcome, negative means unwelcome, and neutral means mixed or no strong preference. Changes update optimism, sentiment stats and graphs. Scores and outcomes stay the same.</p>
                <div className="flex flex-wrap gap-2">
                    {(["all", ...labels] as const).map(label => (
                        <button key={label} type="button" aria-pressed={filter === label} onClick={() => setFilter(label)}
                            className={cn("px-3 py-2 rounded-lg border capitalize aria-pressed:ring-2 ring-stone-700", label === "all" ? "bg-white border-stone-200" : colors[label])}>
                            {label} · {label === "all" ? predictions.length : predictions.filter(p => (p.sentiment ?? "unlabeled") === label).length}
                        </button>
                    ))}
                </div>
                <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search predictions or authors"
                    placeholder="Search predictions or authors" className="rounded-lg border border-stone-300 p-2 w-full" />
                <p className="text-stone-600">{canSave ? "Preview changes in Stats and Graphs. Save with the family PIN to share them with everyone." :
                    "Preview only. Changes last until you leave this year. Sign in to your own family to save labels."}</p>
            </div>
            {count > 0 && <form onSubmit={e => { e.preventDefault(); if (canSave && pin) { onSave(pin); setPin("") } }}
                className="flex flex-wrap items-center gap-2 bg-amber-50 border-y border-amber-200 px-4 py-3">
                <strong>{count} {count === 1 ? "change" : "changes"}</strong>
                <button disabled={saving} type="button" className="underline py-1" onClick={() => { setPin(""); onReset() }}>Discard all</button>
                {canSave && <>
                    <input type="password" autoComplete="off" value={pin} onChange={e => setPin(e.target.value)}
                        placeholder="Family PIN" aria-label="Family PIN" className="sm:ml-auto w-28 rounded-lg border border-stone-300 p-2 bg-white" />
                    <button disabled={saving || !pin} type="submit" className="rounded-lg bg-stone-800 text-white px-3 py-2 disabled:opacity-50">
                        {saving ? "Saving…" : "Save for family"}
                    </button>
                </>}
            </form>}
            {message && <p className="px-4 py-3 bg-stone-100" role="status">{message}</p>}
            <div className="max-h-[58vh] overflow-y-auto divide-y divide-stone-100">
                {shown.map(p => (
                    <label key={p.id} className={cn("flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5 px-4 py-3", changes[p.id] && "bg-amber-50")}>
                        <span className="flex-1">
                            <span className="block text-xs text-stone-500 mb-1">{p.user?.username} · {CATEGORY_LABELS[p.category]}{changes[p.id] && " · Changed"}</span>
                            {p.description}
                        </span>
                        <select value={p.sentiment ?? "unlabeled"} disabled={saving} onChange={e => onEdit(p.id, e.target.value as Label)}
                            className={cn("rounded-lg border p-2 font-medium capitalize", colors[p.sentiment ?? "unlabeled"])}>
                            {labels.map(label => <option key={label} value={label}>{label}</option>)}
                        </select>
                    </label>
                ))}
                {!shown.length && <p className="p-6 text-center text-stone-500">No predictions match.</p>}
            </div>
        </section>
    )
}
