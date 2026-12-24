import { forecastProbability, isValidProbability } from "@/utils/scoring"
import type { ReactNode } from "react"

// Cool blues and warm ambers stay distinct from the green/red outcome icons.
export function probabilityColor(value: number) {
    const end = value < 50 ? [249, 181, 90] : [107, 182, 236]
    const intensity = Math.abs(value - 50) / 50
    return `rgb(${end.map(channel => Math.round(255 - (255 - channel) * intensity)).join(", ")})`
}

export function ProbabilityKey() {
    return (
        <div className="flex items-center gap-2 text-xs text-stone-600 whitespace-nowrap">
            <span>Bet</span>
            {[0, 25, 50, 75, 100].map(value => (
                <span key={value} className="rounded px-1.5 py-1 text-stone-900 tabular-nums" style={{ backgroundColor: probabilityColor(value) }}>
                    {value}%
                </span>
            ))}
        </div>
    )
}

export function ProbabilityCell({ value, children }: { value?: number; children?: ReactNode }) {
    const probability = forecastProbability(value)
    return (
        <td className="px-2 py-3 text-center border-l border-stone-200/50 tabular-nums text-stone-900"
            style={{ backgroundColor: probabilityColor(probability) }}>
            <div className="font-semibold">{probability}%</div>
            {!isValidProbability(value) && <div className="text-xs text-stone-500">default</div>}
            {children}
        </td>
    )
}
