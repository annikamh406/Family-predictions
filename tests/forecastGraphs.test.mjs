import test from 'node:test'
import assert from 'node:assert/strict'
import { buildForecasts, calibration, duel, pairGaps, totalScore, withBotBets, withoutOne } from '../utils/forecastGraphs.ts'
import { labelKey, previewLabels, withLabels } from '../utils/sentiment.ts'
import { playerStats } from '../utils/playerStats.ts'

const question = (id, did_happen, username = 'A') => ({
    id, description: id, did_happen, category: 'highly_likely', user: { username },
})
const bet = (prediction_id, probability, username = 'A') => ({ prediction_id, probability, user: { username } })
const qs = [question('a',true),question('b',false,'B'),question('c',null)]
const bets = [bet('a',100),bet('b',75),bet('c',0),bet('a',0,'B'),bet('b',0,'B')]

test('labels follow family, season, question and wording and previews never mutate the source', () => {
    const setting = {key: labelKey('one',2026,qs[0]), value:'negative'}
    const apply = (family, year, q) => withLabels(family,year,[q],[setting])[0].sentiment
    assert.equal(apply('one',2026,qs[0]),'negative')
    assert.equal(apply('two',2026,qs[0]),undefined)
    assert.equal(apply('one',2025,qs[0]),undefined)
    assert.equal(apply('one',2026,{...qs[0],id:'different'}),undefined)
    assert.equal(apply('one',2026,{...qs[0],description:'changed'}),undefined)
    const old = withLabels('one',2026,qs,[setting])
    const changed = previewLabels(old,{a:'positive',b:'neutral'})
    assert.equal(old[0].sentiment,'negative')
    assert.equal(changed[0].sentiment,'positive')
    assert.equal(previewLabels(changed,{a:'unlabeled'})[0].sentiment,undefined)
    const stats = predictions => playerStats({predictions,bets,scoringRule:'brier'})
    assert.equal(stats(old).people[0].optimism,0)
    assert.equal(stats(changed).people[0].optimism,100)
    assert.deepEqual(stats(old).categories,stats(changed).categories)
})

test('family forecasts, surprises, spread and gaps include defaults but never outside bets', () => {
    const {names, rows} = buildForecasts(qs,[...bets,bet('other',50,'C'),bet('c',-2,'D')])
    assert.deepEqual(names,['A','B'])
    assert.deepEqual(rows.map(r => r.consensus),[50,37.5,25])
    assert.deepEqual(rows.map(r => r.surprise),[50,37.5,null])
    assert.equal(rows[0].spread,50)
    assert.deepEqual(rows[2].defaults,[false,true])
    assert.deepEqual(pairGaps(rows,0,1).map(r => r.gap),[100,75,50])
    assert.deepEqual(buildForecasts(qs,[]).rows,[])
})

test('calibration includes endpoints and exact boundaries, counts a consensus bet once and skips pending', () => {
    const {rows} = buildForecasts(qs,bets)
    const bins = calibration(rows,0,20)
    assert.equal(bins[4].expected,100)
    assert.equal(bins[4].actual,100)
    assert.equal(bins[3].actual,0)
    assert.equal(bins[0].actual,null)
    assert.equal(calibration(rows,1,10)[0].actual,50)
    const family = calibration(rows,-1,10)
    assert.equal(family[5].events.length,1)
    assert.equal(family[3].expected,37.5)
    assert.equal(family.flatMap(g => g.events).length,2)
})

test('duels point toward the better forecast under either rule and handle ties', () => {
    const {rows} = buildForecasts(qs,bets)
    assert.deepEqual(duel(rows,0,1,'brier').map(r => r.advantage),[1,-0.5625])
    assert.deepEqual(duel(rows,0,1,'linear').map(r => r.advantage),[100,-75])
    assert.equal(totalScore(rows,0,'linear'),25)
    assert.equal(totalScore(rows,0,'brier'),0.28125)
    assert.equal(totalScore([rows[2]],0,'brier'),null)
    assert.equal(duel(rows,0,0,'brier')[0].advantage,0)
})

test('removing an event keeps the same players, includes ties, and never modifies results', () => {
    const {rows,names} = buildForecasts(qs,bets)
    for (const rule of ['brier','linear']) {
        const {actual, variants} = withoutOne(rows,names,rule)
        assert.deepEqual(actual,['A'])
        assert.deepEqual(variants.map(v => v.winners),[['B'],['A']])
        assert.deepEqual(variants.map(v => v.changed),[true,false])
        assert.equal(withoutOne(rows.slice(0,1),names,rule).variants.length,0)
        const tied = buildForecasts(qs, [bet('a',100),bet('a',0,'B')])
        assert.deepEqual(withoutOne(tied.rows,tied.names,rule).variants[0].winners,['A','B'])
    }
    assert.equal(rows[0].prediction.did_happen,true)
})

test('bot comparisons reuse saved bets, retain human averages and exclude other years', () => {
    const family = buildForecasts(qs,bets)
    const comparison = withBotBets(family, [
        bet('a', 100, 'Optimist'), bet('a', 0, 'Pessimist'),
        bet('a', 87, 'Wildcard'), bet('a', 50, 'Consensus'), bet('other', 20, 'Other'),
    ])
    assert.deepEqual(comparison.names,['A','B','Consensus','Optimist','Pessimist','Wildcard'])
    assert.deepEqual(comparison.rows[0].bets,[100,0,50,100,0,87])
    assert.deepEqual(comparison.rows[1].bets,[75,0,50,50,50,50])
    assert.equal(comparison.rows[1].defaults[5],true)
    assert.deepEqual(comparison.rows.map(r => r.consensus),[50,37.5,25])
    assert.deepEqual(pairGaps(comparison.rows,0,1).map(r => r.gap),[100,75,50])
    assert.equal(pairGaps([comparison.rows[0]],0,5)[0].gap,13)
    assert.deepEqual(family.names,['A','B'])
    assert.equal(withBotBets(family,[]),family)
})
