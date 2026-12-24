import assert from 'node:assert/strict'
import test from 'node:test'
import { playerStats } from '../utils/playerStats.ts'
import { sentimentFor } from '../utils/sentiment.ts'

const question = (id, did_happen, sentiment, username = 'A', category = 'highly_likely') =>
    ({ id, description: id, did_happen, sentiment, user: { username }, category })
const bet = (prediction_id, probability, username = 'A') => ({ prediction_id, probability, user: { username } })
const stats = (predictions, bets, scoringRule = 'brier') => playerStats({ predictions, bets, scoringRule })

test('distribution includes endpoints and defaults, optimism reverses negative events and skips neutral or unknown ones', () => {
    const predictions = [question('a', true, 'positive'), question('b', false, 'negative'),
        question('c', null, 'neutral'), question('d', true, undefined)]
    const { people: [person] } = stats(predictions, [bet('a', 100), bet('b', 10), bet('c', 0), bet('d', NaN)])
    assert.deepEqual(person.bins, [1,1,0,0,0,1,0,0,0,1])
    assert.equal(person.bullishness, 40)
    assert.equal(person.optimism, 95)
    assert.equal(person.bold, 3)
    assert.equal(person.solo.length, 0)
})

test('solo calls require everyone else to be on the other side and an actual outcome', () => {
    const predictions = [question('a', true), question('b', false), question('c', null), question('d', false)]
    const { people } = stats(predictions, [
        bet('a', 60), bet('a', 20, 'B'), bet('a', 0, 'C'),
        bet('b', 40), bet('b', 70, 'B'), bet('b', 50, 'C'),
        bet('c', 60), bet('c', 30, 'B'), bet('c', 20, 'C'),
        bet('d', 30), bet('d', 70, 'B'), bet('d', 80, 'C'),
    ])
    const player = people.find(p => p.username === 'A')
    assert.deepEqual(player.solo.map(p => p.id), ['a', 'd'])
    assert.equal(player.optimism, null)
})

test('category leaders follow the scoring switch and do not count unsettled questions', () => {
    const predictions = [question('a', true), question('b', true), question('c', null)]
    const bets = [bet('a', 100), bet('b', 10), bet('a', 51, 'B'), bet('b', 51, 'B'), bet('c', 100)]
    assert.equal(stats(predictions, bets).categories[0].winners[0].username, 'B')
    const [first, second] = stats(predictions, bets, 'linear').categories
    assert.equal(first.winners[0].username, 'A')
    assert.equal(first.winners[0].score, 10)
    assert.equal(first.resolved, 2)
    assert.equal(first.total, 3)
    assert.deepEqual(second.winners, [])
})

test('category ties are shared and betting in another category does not qualify a player', () => {
    const predictions = [question('a', false), question('b', null, 'neutral', 'C', 'highly_unlikely')]
    const bets = [bet('a', 70), bet('a', 70, 'B'), bet('b', 80, 'C')]
    for (const rule of ['brier', 'linear']) {
        const { categories } = stats(predictions, bets, rule)
        assert.deepEqual(categories[0].winners.map(w => w.username), ['A', 'B'])
        assert.deepEqual(categories[3].winners, [])
    }
})

test('own matrix keeps authors separate, distinguishes missing bets from missing questions and shows pending outcomes', () => {
    const predictions = [question('a', true), question('b', false, 'neutral', 'B'),
        question('c', null, 'negative', 'A', 'mildly_likely'), question('d', true, 'positive', 'C')]
    const bets = [bet('c', 80), bet('b', 0, 'B'), bet('a', 100, 'B')]
    const [a, b, c] = stats(predictions, bets).own
    assert.equal(a.cells[0].score, 0.25)
    assert.equal(a.cells[0].items[0].isDefault, true)
    assert.equal(a.cells[1].items[0].probability, 80)
    assert.equal(a.cells[1].score, null)
    assert.deepEqual(a.cells[2].items, [])
    assert.equal(b.cells[0].score, 0)
    assert.equal(c.hasBets, false)
    assert.equal(c.cells[0].score, null)
    assert.equal(stats(predictions, bets, 'linear').own[1].cells[0].score, 50)
})

test('new wording and other families never receive guessed sentiment', () => {
    assert.equal(sentimentFor('other', 2025, 'An unreviewed question'), undefined)
    assert.equal(sentimentFor('fd38c7a5-41d8-4154-8546-d8401b72683c', 2026, 'An unreviewed question'), undefined)
})

test('sentiment columns retain original bets, while optimism weights each favorable outcome equally', () => {
    const questions = [question('a', true, 'positive'), question('b', null, 'positive'),
        question('c', false, 'negative'), question('d', true, 'neutral'), question('e', true)]
    const { people, sentimentGroups } = stats(questions, [
        bet('a', 100), bet('b', 90), bet('c', 80), bet('d', 20), bet('e', 10), bet('a', 30, 'B')
    ])
    const player = people.find(p => p.username === 'A')
    assert.equal(player.bullishness, 60)
    assert.equal(player.optimism, 70)
    assert.deepEqual(player.bySentiment.map(g => g.mean), [95, 80, 20])
    assert.deepEqual(sentimentGroups, [
        { sentiment: 'positive', total: 2, resolved: 1, mean: 67.5 },
        { sentiment: 'negative', total: 1, resolved: 1, mean: 65 },
        { sentiment: 'neutral', total: 1, resolved: 1, mean: 35 },
    ])
    assert.equal(people.find(p => p.username === 'B').bySentiment[1].items[0].isDefault, true)
})

test('sentiment scores use resolved outcomes only and distinguish pending and absent groups', () => {
    const questions = [question('a', true, 'negative'), question('b', false, 'negative'),
        question('c', null, 'negative'), question('d', null, 'neutral')]
    const bets = [bet('a', 75), bet('b', 50), bet('c', 100), bet('d', 0)]
    const [positive, negative, neutral] = stats(questions, bets).people[0].bySentiment
    assert.equal(positive.mean, null)
    assert.equal(positive.score, null)
    assert.equal(negative.score, (0.0625 + 0.25) / 2)
    assert.equal(negative.items[2].score, null)
    assert.equal(neutral.mean, 0)
    assert.equal(neutral.score, null)
    assert.equal(stats(questions, bets, 'linear').people[0].bySentiment[1].score, 25)
})
