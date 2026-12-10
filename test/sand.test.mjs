import assert from 'node:assert/strict'
import { test } from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

const stage = (pet, stat, direction) =>
  pet.marks.find(m => m.isActive && m.baseId === 'stat_stage_' + stat + '_' + direction)?.stack ?? 0

test('法咒次回合降低双防 沙暴吞噬按解除的等级蓄力 只强化下一次攻击', async t => {
  const { a, b, battle, round } = await scenario(t, 305, ['shabaotunshi', 'shashipifu', 'zhongquan'], {
    right: 305, rightMoves: ['lingzhaofazhou'],
  })
  battle.random = () => 0.5
  await round(undefined, 'lingzhaofazhou')
  assert.ok(has(a.activePet, mark('fazhou')))
  assert.equal(stage(a.activePet, 'def', 'down'), 0)
  await round('shabaotunshi')
  assert.equal(stage(a.activePet, 'def', 'down'), 0)
  assert.equal(stage(a.activePet, 'spd', 'down'), 0)
  assert.equal(has(a.activePet, mark('fazhou')), false)
  const charge = () => a.activePet.marks.find(m => m.baseId === mark('shabaotunshi') && m.isActive)
  assert.equal(charge()?.stack, 2)
  await round('shashipifu')
  assert.equal(charge()?.stack, 2)
  const hp = b.activePet.currentHp
  await round('zhongquan')
  const boosted = hp - b.activePet.currentHp
  assert.equal(charge()?.baseId, undefined)
  const before = b.activePet.currentHp
  await round('zhongquan')
  const normal = before - b.activePet.currentHp
  assert.ok(Math.abs(boosted - normal * 1.2) < 2, JSON.stringify({ boosted, normal }))
})

test('沙暴拳对弱化目标回复30怒气 法咒在下一回合出手前生效', async t => {
  const { a, b, battle, round } = await scenario(t, 305, ['lingzhaofazhou', 'shabaoquan'], { right: 305 })
  battle.random = () => 0.5
  a.currentRage = 25
  await round('shabaoquan')
  const normalBalance = a.currentRage
  await round('lingzhaofazhou')
  assert.equal(stage(b.activePet, 'def', 'down'), 0)
  a.currentRage = 25
  await round('shabaoquan')
  assert.equal(stage(b.activePet, 'def', 'down'), 1)
  assert.equal(stage(b.activePet, 'spd', 'down'), 1)
  assert.equal(a.currentRage, normalBalance + 30)
})

test('沙漠领域传给换上的队友 半血以上和半血以下分别结算', async t => {
  const { a, b, battle, round } = await scenario(t, 305, ['shashipifu'], { bench: true, right: 305 })
  battle.random = () => 0.5
  assert.ok(has(a.activePet, mark('shamolingyu')))
  await round('switch')
  assert.ok(has(a.activePet, mark('shamolingyu')))
  a.activePet.currentHp = Math.ceil(a.activePet.stat.maxHp / 2)
  const before = b.activePet.currentHp
  await round('skill_lizhua')
  const normal = before - b.activePet.currentHp
  a.activePet.currentHp = Math.ceil(a.activePet.stat.maxHp / 2) - 1
  const middle = b.activePet.currentHp
  await round('skill_lizhua')
  const boosted = middle - b.activePet.currentHp
  assert.ok(Math.abs(boosted - normal * 1.15) < 2, JSON.stringify({ boosted, normal }))
})

test('沙咒提高受到的暴击伤害 挨暴击后利爪分别强化双攻', async t => {
  const { a, b, battle, round } = await scenario(t, 305, ['zhimingshazhou', 'zhongquan'], { right: 305 })
  battle.random = () => 0.01
  const before = b.activePet.currentHp
  await round('zhongquan')
  const normal = before - b.activePet.currentHp
  assert.equal(stage(b.activePet, 'atk', 'up'), 1)
  assert.equal(stage(b.activePet, 'spa', 'up'), 1)
  battle.random = () => 0.5
  await round('zhimingshazhou')
  assert.ok(has(b.activePet, mark('shazhou')))
  assert.equal(stage(b.activePet, 'atk', 'up'), 1)
  battle.random = () => 0.01
  const middle = b.activePet.currentHp
  await round('zhongquan')
  const boosted = middle - b.activePet.currentHp
  assert.ok(Math.abs(boosted - normal * 1.35) < 2, JSON.stringify({ boosted, normal }))
  assert.equal(stage(b.activePet, 'atk', 'up'), 2)
  assert.equal(stage(a.activePet, 'atk', 'up'), 0)
})

test('黄泉沙暴实际支付体力 附加威力到514点封顶', async t => {
  const { a, b, battle, round } = await scenario(t, 305, ['huangquanshabao'], {
    right: 305, rightMoves: ['zhongquan'], rightOverrides: { level: 1 },
    leftOverrides: { evs: { hp: 255, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } },
  })
  battle.random = () => 0.5
  const results = []
  for (const hp of [101, 515, a.activePet.stat.maxHp]) {
    assert.ok(a.activePet.stat.maxHp > 515)
    a.activePet.currentHp = hp
    b.activePet.currentHp = 5000
    a.currentRage = 100
    await round('huangquanshabao')
    assert.equal(a.activePet.currentHp, 1)
    results.push(5000 - b.activePet.currentHp)
  }
  assert.ok(results[1] > results[0])
  assert.equal(results[2], results[1])
})
