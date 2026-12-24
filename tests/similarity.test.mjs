import test from 'node:test'
import assert from 'node:assert/strict'
import { averageGaps, fitMap, playerMap } from '../utils/similarity.ts'
import { pairGaps, mean } from '../utils/forecastGraphs.ts'

const rows = [[10, 10, 15, 80, 90], [0, 0, 40, 75, 10], [50, 50, 80, 10, 25]].map(bets => ({bets}))
const distance = (p,q) => Math.hypot(p.x - q.x, p.y - q.y)

test('map and heatmap gaps match the per-event comparison for every pair and filter', () => {
    for (const subset of [rows, rows.slice(1)]) {
        const gaps = averageGaps(subset)
        gaps.forEach((row,i) => row.forEach((gap,j) => {
            assert.equal(gap, mean(pairGaps(subset,i,j).map(item => item.gap)))
        }))
    }
})

test('overview fits a planar triangle, stays stable and keeps identical bettors together', () => {
    const triangle = [[0,3,5],[3,0,4],[5,4,0]]
    const points = playerMap(triangle)
    triangle.forEach((row,i) => row.forEach((gap,j) => {
        assert.ok(Math.abs(distance(points[i],points[j]) - gap) < 0.001)
    }))
    const gaps = averageGaps(rows)
    const overview = playerMap(gaps)
    assert.deepEqual(playerMap(gaps), overview)
    assert.equal(distance(overview[0], overview[1]), 0)
    assert.ok(distance(overview[0], overview[2]) < distance(overview[0], overview[3]))
})

test('every distance from the chosen player is exact, even for non-planar data', () => {
    const gaps = averageGaps(rows)
    gaps.forEach((row,i) => {
        const points = playerMap(gaps,i)
        row.forEach((gap,j) => assert.ok(Math.abs(distance(points[i],points[j]) - gap) < 1e-8))
    })
})

test('empty data, total agreement, and single questions need no approximation', () => {
    assert.deepEqual(playerMap(averageGaps([])), [])
    for (const bets of [[50],[20,20],[50,50,50,50],[30,10,30,40,99,0]]) {
        const gaps = averageGaps([{bets}])
        const points = playerMap(gaps)
        gaps.forEach((row,i) => row.forEach((gap,j) => assert.equal(distance(points[i],points[j]), gap)))
    }
})

test('map fills wide and narrow panels without stretching distances or focus rings', () => {
    for (const [width,height] of [[562,489],[265,294]]) {
        const line = [{x:0,y:0},{x:10,y:0}]
        const diagonal = Math.hypot(width-40, height-40)
        assert.ok(fitMap(line, width, height).scale * 10 > diagonal * 0.98)
        const layout = playerMap(averageGaps(rows), 2)
        const {points, scale} = fitMap(layout, width, height)
        points.forEach((p,i) => {
            assert.ok(p.x >= 19.99 && p.x <= width - 19.99)
            assert.ok(p.y >= 19.99 && p.y <= height - 19.99)
            points.forEach((q,j) => assert.ok(Math.abs(distance(p,q)/scale - distance(layout[i],layout[j])) < 1e-8))
        })
    }
})
