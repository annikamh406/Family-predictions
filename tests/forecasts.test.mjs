import test from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORY_ORDER } from '../utils/predictions.ts'
import { addExtra, canInsertForecast, forecastFields, forecastProblems, forecastProgress, forecastQueue } from '../utils/forecasts.ts'
import { playerStats } from '../utils/playerStats.ts'

const likely = 'mildly_likely'
const unlikely = 'mildly_unlikely'
const row = (id, category, description = id, user_id = 'A') =>
    ({ id, category, description, user_id, user: { username: user_id }, did_happen: null })
const four = CATEGORY_ORDER.map(c => row(c, c))

test('saved rows reserve space for unfilled categories, including an insert from a stale tab', () => {
    const two = [row('one', likely), row('two', likely)]
    assert.ok(canInsertForecast(two, row('three', likely)))
    const three = [...two, row('three', likely)]
    assert.ok(!canInsertForecast(three, row('four', likely)))
    assert.ok(canInsertForecast(three, row('four', unlikely)))
    assert.ok(!canInsertForecast(four, row('blank', likely, ' ')))
    assert.ok(!canInsertForecast([...four, ...two], row('seven', unlikely)))
})

test('each category always has a field, even when both additions are in one category', () => {
    const fields = forecastFields([row('one', likely), row('two', likely), row('three', likely)])
    assert.equal(fields.length, 6)
    assert.deepEqual(fields.filter(f => f.category === likely).map(f => [f.key, f.extra]),
        [['one', false], ['two', true], ['three', true]])
    assert.deepEqual(forecastProgress(fields), { missing: CATEGORY_ORDER.filter(c => c !== likely), count: 3, extras: 2 })
    assert.equal(addExtra(fields, unlikely, 'another'), fields)
})

test('empty optional inputs reserve slots, and removing one frees it for any category', () => {
    const base = forecastFields([])
    assert.equal(base.filter(f => !f.extra).length, 4)
    const twice = addExtra(addExtra(base, likely, 'a'), likely, 'b')
    assert.equal(addExtra(twice, unlikely, 'c'), twice)
    assert.equal(forecastProgress(twice).count, 0)
    const split = addExtra(twice.filter(f => f.key !== 'a'), unlikely, 'c')
    assert.deepEqual(split.filter(f => f.extra).map(f => f.category), [likely, unlikely])
    assert.equal(addExtra(split, likely, 'd'), split)
})

test('the phase gate checks four to six real predictions and all categories separately per author', () => {
    assert.ok(forecastProblems([]).length)
    assert.deepEqual(forecastProblems(four), [])
    const five = [...four, row('five', likely)]
    assert.deepEqual(forecastProblems(five), [])
    const six = [...five, row('six', likely)]
    assert.deepEqual(forecastProblems(six), [])
    assert.deepEqual(forecastProblems([...five, row('six', unlikely)]), [])
    assert.ok(forecastProblems([...six, row('seven', unlikely)]).length)
    assert.match(forecastProblems(six.slice(1)).join(' '), /Highly Likely/)
    assert.match(forecastProblems([...six, row('draft', likely, ' ', 'B')]).join(' '), /B still needs/)
    assert.ok(forecastProblems([...four, row('blank', likely, '\t')]).length)
})

test('a rapid insert, edit and removal reuse the inserted ID and leave siblings untouched', async () => {
    const calls = []
    const queue = forecastQueue(four, async (old, next) => {
        calls.push([old?.id, next?.description])
        await Promise.resolve()
        return next ? { id: old?.id ?? 'created', ...next } : undefined
    })
    await Promise.all([queue.save('extra', { category: likely, description: 'first' }),
        queue.save('extra', { category: likely, description: 'revised' }), queue.save('extra', null)])
    assert.deepEqual(calls, [[undefined, 'first'], ['created', 'revised'], ['created', undefined]])
    assert.equal(queue.get('extra'), undefined)
    assert.equal(queue.get(likely).description, likely)
})

test('failed saves keep the original ID for retry and do not block other predictions', async () => {
    const queue = forecastQueue(four, async (old, next) => {
        if (next.description === 'failed') throw new Error('failed')
        return { ...old, ...next }
    })
    await assert.rejects(queue.save(likely, { category: likely, description: 'failed' }))
    assert.equal(queue.get(likely).description, likely)
    await queue.save(unlikely, { category: unlikely, description: 'next' })
    assert.equal(queue.get(unlikely).description, 'next')
})

test('repeated categories score by prediction ID, including the author breakdown', () => {
    const predictions = ['one', 'two', 'three'].map(id => ({ ...row(id, likely), did_happen: true }))
    const bets = predictions.map(({ id, user }, i) => ({ prediction_id: id, user, probability: [0,50,100][i] }))
    const stats = playerStats({ predictions, bets, scoringRule: 'brier' })
    assert.equal(stats.categories[1].total, 3)
    assert.equal(stats.own[0].cells[1].items.length, 3)
    assert.equal(stats.own[0].cells[1].score, 1.25 / 3)
})
