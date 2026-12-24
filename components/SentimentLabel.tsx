import type { Sentiment } from "@/utils/sentiment"

const colors = {
    positive: "bg-teal-50 text-teal-800 border-teal-200",
    negative: "bg-orange-50 text-orange-900 border-orange-200",
    neutral: "bg-stone-50 text-stone-600 border-stone-200",
}

export function SentimentLabel({ sentiment }: { sentiment?: Sentiment }) {
    if (!sentiment) return null
    return (
        <span title="Family sentiment if this event happens"
            className={`text-[11px] font-semibold capitalize px-1.5 py-0.5 rounded border ${colors[sentiment]}`}>
            {sentiment}
        </span>
    )
}
