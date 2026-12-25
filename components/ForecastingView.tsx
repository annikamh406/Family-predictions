'use client'

import { useEffect, useRef, useState } from "react"
import { useUser } from "@/contexts/UserContext"
import { Loader2, Check, Plus, X, LayoutGrid, Table2 } from "lucide-react"
import { ForecastingSummary } from "./ForecastingSummary"
import { CATEGORY_LABELS, CATEGORY_BG_COLORS, CATEGORY_COLORS, CATEGORY_ORDER } from "@/utils/predictions"
import { addExtra, EXTRA_LIMIT, forecastFields, forecastProgress, forecastQueue, type ForecastField } from "@/utils/forecasts"
import { readForecasts, writeForecast, type ForecastScope } from "@/utils/forecastStorage"
import { cn } from "@/utils/cn"

type Field = ForecastField & { status?: 'saving' | 'saved' | 'removing' | 'error' | 'removeError'; error?: string }

export function ForecastingView({ year }: { year: number }) {
    const { user, family, viewingFamily, isViewingOtherFamily } = useUser()
    if (!viewingFamily) return null
    if (isViewingOtherFamily || !user || !family) return (
        <div className="space-y-4">
            <h1 className="text-2xl font-bold">{viewingFamily.name}’s {year} Forecast</h1>
            <p className="text-sm text-stone-500">Viewing another family’s predictions (read-only).</p>
            <ForecastingSummary year={year} familyId={viewingFamily.id} />
        </div>
    )
    return <Editor key={[family.id, user.id, year].join('/')} year={year} userId={user.id} familyId={family.id} />
}

function Editor({ year, userId, familyId }: ForecastScope) {
    const [summary, setSummary] = useState(false)
    const [fields, setFields] = useState<Field[]>([])
    const [loadError, setLoadError] = useState(false)
    const [retry, setRetry] = useState(0)
    const [focusKey, setFocusKey] = useState("")
    const queue = useRef<ReturnType<typeof forecastQueue> | null>(null)
    const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
    const revisions = useRef(new Map<string, number>())
    const sequence = useRef(0)

    useEffect(() => {
        const scope = { year, userId, familyId }
        const pending = timers.current
        let active = true
        readForecasts(scope).then(rows => {
            if (!active) return
            queue.current = forecastQueue(rows, (original, next) => writeForecast(scope, original, next))
            setFields(forecastFields(rows))
            setLoadError(false)
        }).catch(() => { if (active) setLoadError(true) })
        return () => {
            active = false
            pending.forEach(clearTimeout)
        }
    }, [year, userId, familyId, retry])

    const patch = (key: string, changes: Partial<Field>) =>
        setFields(prev => prev.map(field => field.key === key ? { ...field, ...changes } : field))

    function cancelTimer(key: string) {
        clearTimeout(timers.current.get(key))
        timers.current.delete(key)
        const revision = (revisions.current.get(key) ?? 0) + 1
        revisions.current.set(key, revision)
        return revision
    }

    async function save(field: Field, remove = false) {
        const { key, category } = field
        const store = queue.current
        if (!store) return
        const revision = cancelTimer(key)
        const description = field.description.trim()
        if (!remove && !description) {
            // Clearing a textarea by accident must not delete a saved bet or leave a blank event.
            await store.idle()
            if (revision !== revisions.current.get(key)) return
            const saved = store.get(key)
            patch(key, { description: saved?.description ?? "", status: saved ? "saved" : undefined })
            return
        }
        patch(key, { status: remove ? "removing" : "saving" })
        try {
            await store.save(key, remove ? null : { category, description })
            if (revision !== revisions.current.get(key)) return
            if (remove) setFields(prev => prev.filter(f => f.key !== key))
            else patch(key, { status: "saved" })
        } catch (error) {
            if (revision === revisions.current.get(key)) {
                patch(key, { status: remove ? "removeError" : "error", error: error instanceof Error ? error.message :
                    remove ? "Couldn’t remove. Try again." : "Couldn’t save. Try again." })
            }
        }
    }

    function change(field: Field, description: string) {
        cancelTimer(field.key)
        patch(field.key, { description, status: undefined })
        if (description.trim()) {
            timers.current.set(field.key, setTimeout(() => save({ ...field, description }), 900))
        }
    }

    const { missing, count } = forecastProgress(fields)
    const extras = fields.filter(f => f.extra).length
    const full = extras >= EXTRA_LIMIT
    const busy = fields.some(f => f.status === "saving" || f.status === "removing")

    if (loadError) return <div role="alert" className="text-center">
        Couldn’t load your predictions. <button className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button>
    </div>
    if (!fields.length) return <div className="p-8"><Loader2 className="animate-spin size-6 mx-auto text-stone-400" /></div>

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold text-stone-800">Your {year} Forecast</h1>
                <div className="flex gap-1">
                    {["Predictions", "Summary"].map((label, i) => (
                        <button key={label} type="button" aria-pressed={summary === Boolean(i)}
                            onClick={() => { setFocusKey(""); setSummary(i === 1) }}
                            className={cn("flex items-center gap-2 px-3 py-2 rounded-full text-sm font-medium",
                                summary === Boolean(i) ? "bg-stone-800 text-white" : "text-stone-600 hover:bg-stone-100")}>
                            {i ? <Table2 className="size-4" /> : <LayoutGrid className="size-4" />}{label}
                        </button>
                    ))}
                </div>
            </div>

            {summary ? busy ? <p role="status">Saving predictions…</p> : <>
                {fields.some(f => f.status === "error" || f.status === "removeError") && <p role="alert">Some edits didn’t save. Go back to Predictions to retry.</p>}
                <ForecastingSummary year={year} familyId={familyId} />
            </> : <>
                <div className="space-y-1 text-sm text-stone-600">
                    <p>Make one prediction in each category. Use + to add up to two more in any category.</p>
                    <p aria-live="polite" className="font-medium text-stone-800">
                        {missing.length ? (CATEGORY_ORDER.length - missing.length) + " of 4 categories filled" :
                            count + " predictions · All categories filled"}
                        {" · "}{extras} of {EXTRA_LIMIT} extras used
                    </p>
                </div>
                {CATEGORY_ORDER.map(cat => {
                    const label = CATEGORY_LABELS[cat]
                    const group = fields.filter(f => f.category === cat)
                    return (
                        <section key={cat} className={cn("p-4 pb-1 sm:p-5 sm:pb-2 rounded-2xl border space-y-2", CATEGORY_BG_COLORS[cat])}>
                            <div className="flex items-center justify-between gap-2">
                                <h2 className={cn("px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider", CATEGORY_COLORS[cat])}>{label}</h2>
                                <button type="button" disabled={full} aria-label={"Add another " + label + " prediction"}
                                    title={full ? "Two extras already added" : "Add another " + label + " prediction"}
                                    onClick={() => {
                                        const key = "extra-" + (++sequence.current)
                                        setFields(prev => addExtra(prev, cat, key))
                                        setFocusKey(key)
                                    }}
                                    className="size-9 rounded-full flex items-center justify-center bg-white/80 hover:bg-white shadow-sm disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed">
                                    <Plus aria-hidden className="size-5" />
                                </button>
                            </div>
                            {group.map((field, i) => {
                                const { key, status } = field
                                const name = label + " prediction " + (i + 1)
                                return <div key={key} className="space-y-1">
                                    {field.extra && <div className="flex items-center justify-between">
                                        <span className="text-sm font-medium">Extra prediction</span>
                                        <button type="button" aria-label={"Remove " + name} disabled={status === 'removing'}
                                            className="flex items-center gap-1 rounded-lg px-2 py-2 text-sm hover:bg-white/60"
                                            onClick={() => {
                                                if ((field.description.trim() || queue.current?.get(key)) && !confirm("Remove this extra prediction and any bets on it?")) return
                                                void save(field, true)
                                            }}><X aria-hidden className="size-4" /> Remove</button>
                                    </div>}
                                    <textarea aria-label={name} autoFocus={key === focusKey}
                                        required={!field.extra} disabled={status === "removing"} value={field.description}
                                        placeholder={"Enter your " + label.toLowerCase() + " prediction…"}
                                        onChange={e => change(field, e.target.value)}
                                        onBlur={() => {
                                            if (timers.current.has(key) || !field.description.trim()) void save(field)
                                        }}
                                        className="block w-full bg-white/70 rounded-xl p-3 sm:p-4 text-stone-900 placeholder:text-stone-500 focus:ring-2 focus:ring-stone-600 resize-y min-h-24 text-base sm:text-lg shadow-inner" />
                                    <div role="status" className="flex min-h-4 items-center gap-1 text-xs">
                                        {!status ? null : status === 'saved' ? <><Check className="size-3" /> Saved</> :
                                            status === 'removeError' ? <span className="text-red-800">{field.error}</span> :
                                            status === 'error' ? <span className="text-red-800">{field.error}{" "}
                                                <button className="underline" onClick={() => save(field)}>Retry save</button></span> :
                                            status === 'removing' ? "Removing…" : "Saving…"}
                                    </div>
                                </div>
                            })}
                        </section>
                    )
                })}
                <p className="text-sm text-stone-500 text-center">Predictions save automatically as you type.</p>
            </>}
        </div>
    )
}
