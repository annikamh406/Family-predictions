import type { EventRow } from "./forecastGraphs.ts"

export function averageGaps(rows: EventRow[]) {
    const players = rows[0]?.bets ?? []
    return players.map((_, i) => players.map((_, j) =>
        rows.reduce((sum, row) => sum + Math.abs(row.bets[i] - row.bets[j]), 0) / rows.length))
}

type Point = { x: number; y: number }

// Metric multidimensional scaling. Each pair votes for a displacement in its
// current direction with length equal to its actual mean gap (SMACOF).
function fit(gaps: number[][], initial: Point[], focus: number) {
    const n = gaps.length
    let points = initial
    let error = Infinity
    for (let step = 0; step < 160; step++) {
        const next = points.map(() => ({ x: 0, y: 0 }))
        let stress = 0
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < i; j++) {
                const dx = points[i].x - points[j].x, dy = points[i].y - points[j].y
                const length = Math.hypot(dx, dy)
                stress += (length - gaps[i][j]) ** 2
                const scale = gaps[i][j] / (length || 1)
                next[i].x += dx * scale
                next[i].y += dy * scale
                next[j].x -= dx * scale
                next[j].y -= dy * scale
            }
        }
        if (error - stress < 1e-8) break
        error = stress
        // In focus mode keep the origin fixed and project each update onto
        // the circle at that player's exact distance from the chosen person.
        const sum = focus < 0 ? { x: 0, y: 0 } :
            points.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 })
        points = next.map((p, i) => {
            const x = p.x + sum.x, y = p.y + sum.y
            if (focus < 0) return { x: x / n, y: y / n }
            const angle = Math.atan2(y, x)
            return { x: gaps[focus][i] * Math.cos(angle), y: gaps[focus][i] * Math.sin(angle) }
        })
    }
    return { points, error }
}

export function playerMap(gaps: number[][], focus = -1): Point[] {
    if (!gaps.length) return []
    let a = 0, b = 0
    gaps.forEach((row, i) => row.forEach((d, j) => {
        if (d > gaps[a][b]) { a = i; b = j }
    }))

    // One question (or identical rankings) often gives an exact line.
    const line = gaps.map(row => ({ x: row[a] - (focus < 0 ? 0 : gaps[focus][a]), y: 0 }))
    if (gaps.every((row, i) => row.every((d, j) => Math.abs(Math.abs(line[i].x - line[j].x) - d) < 1e-8))) return line

    if (focus >= 0) {
        const overview = playerMap(gaps)
        const start = overview.map(({ x, y }, i) => {
            const angle = Math.atan2(y - overview[focus].y, x - overview[focus].x)
            return { x: gaps[focus][i] * Math.cos(angle), y: gaps[focus][i] * Math.sin(angle) }
        })
        return fit(gaps, start, focus).points
    }

    // Try several deterministic starting arrangements to avoid local minima.
    // Identical sets of bets must always occupy the same spot.
    const ids = gaps.map(row => row.indexOf(0))
    let best: ReturnType<typeof fit> | undefined
    for (let k = 0; k < 10; k++) {
        const start = ids.map(id => {
            const angle = id * (2 * Math.PI / gaps.length + k * 2.4)
            return { x: Math.cos(angle), y: Math.sin(angle) }
        })
        const result = fit(gaps, start, focus)
        if (!best || result.error < best.error) best = result
    }
    // Orient the widest pair horizontally without changing any distances.
    const points = best!.points
    const angle = Math.atan2(points[b].y - points[a].y, points[b].x - points[a].x)
    return points.map(({ x, y }) => ({
        x: x * Math.cos(angle) + y * Math.sin(angle),
        y: y * Math.cos(angle) - x * Math.sin(angle),
    }))
}

// The map has no directional axes. Rotate it to find the largest uniform
// scale that fits the panel, keeping distances and the focus rings in sync.
export function fitMap(layout: Point[], width: number, height: number) {
    const inset = 20
    let best = { points: layout, scale: 0 }
    if (!layout.length || Math.min(width, height) <= 2 * inset) return best
    for (let degrees = -90; degrees < 90; degrees++) {
        const angle = degrees * Math.PI / 180
        const c = Math.cos(angle), s = Math.sin(angle)
        const rotated = layout.map(({ x, y }) => ({ x: x*c - y*s, y: x*s + y*c }))
        const xs = rotated.map(p => p.x), ys = rotated.map(p => p.y)
        const left = Math.min(...xs), right = Math.max(...xs)
        const top = Math.min(...ys), bottom = Math.max(...ys)
        const scale = Math.min((width - 2*inset)/(right - left), (height - 2*inset)/(bottom - top))
        if (!Number.isFinite(scale) || scale <= best.scale) continue
        const points = rotated.map(({ x, y }) => ({
            x: width/2 + (x - (left + right)/2) * scale,
            y: height/2 + (y - (top + bottom)/2) * scale,
        }))
        best = { points, scale }
    }
    return best
}
