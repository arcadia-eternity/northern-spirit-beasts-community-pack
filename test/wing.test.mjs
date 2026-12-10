import assert from 'node:assert/strict'
import { test } from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

const altitude = pet => pet.marks.find(m => m.isActive && m.baseId === mark('shengkong'))?.stack ?? 0

test('腾飞按命中累加升空，四层封顶，暴击清空后重新累加', async t => {
  const { a, b, battle, round } = await scenario(t, 307, ['kongzhizhuzai', 'fuchongcaita', 'wucailingbo'], {
    right: 307, rightMoves: ['jingzuanti'],
  })
  const pet = a.activePet
  const rival = b.activePet
  battle.random = () => 0.5
  const hits = []
  const rage = []
  battle.registerListener(({ type, data }) => {
    if (type === 'DAMAGE' && data.target === rival.id) hits.push(data.damage)
    if (type === 'RAGE_CHANGE' && data.player === a.id && data.reason === 'effect') rage.push(data.after - data.before)
  })
  await round('fuchongcaita')
  const base = hits.at(-1)
  assert.ok(base > 0)
  await round('kongzhizhuzai')
  assert.ok(has(pet, mark('tengfei')))
  for (let n = 1; n <= 5; n++) {
    pet.currentHp = pet.stat.maxHp
    b.currentRage = b.maxRage
    await round(undefined, 'jingzuanti')
    assert.equal(altitude(pet), Math.min(n, 4))
  }
  rival.currentHp = rival.stat.maxHp
  await round('fuchongcaita')
  assert.ok(hits.at(-1) > base * 1.5)
  a.currentRage = 40
  rival.currentHp = rival.stat.maxHp
  await round('wucailingbo')
  assert.deepEqual(rage, [20])
  battle.random = () => 0
  pet.currentHp = pet.stat.maxHp
  b.currentRage = b.maxRage
  await round(undefined, 'jingzuanti')
  assert.equal(altitude(pet), 0)
  assert.ok(has(pet, mark('tengfei')))
  battle.random = () => 0.5
  pet.currentHp = pet.stat.maxHp
  b.currentRage = b.maxRage
  await round(undefined, 'jingzuanti')
  assert.equal(altitude(pet), 1)
})

test('空步仅在下一回合抵挡35%并等额反弹，连续使用不续期', async t => {
  const { a, b, battle, round } = await scenario(t, 307, ['lingyikongbu'], { right: 307, rightMoves: ['jianjiao'] })
  battle.random = () => 0.5
  a.currentRage = a.maxRage
  const damages = []
  battle.registerListener(({ type, data }) => {
    if (type === 'DAMAGE') damages.push(data)
  })
  await round('lingyikongbu', 'jianjiao')
  assert.ok(has(a.activePet, mark('kongbu')))
  assert.equal(damages.length, 1)
  assert.ok(!damages[0].result.trace.some(s => s.kind === 'prevent'))
  damages.length = 0
  a.currentRage = a.maxRage
  await round('lingyikongbu', 'jianjiao')
  const incoming = damages.find(hit => hit.target === a.activePet.id)
  const reflected = damages.filter(hit => hit.target === b.activePet.id)
  const prevented = incoming.result.trace.find(step => step.kind === 'prevent')
  assert.ok(prevented)
  assert.ok(Math.abs(prevented.before * 0.35 - (prevented.before - prevented.after)) < 1)
  assert.deepEqual(reflected.map(hit => hit.damage), [prevented.before - prevented.after])
  assert.equal(has(a.activePet, mark('kongbu')), false)
})

test('银月随换场生效一回合，灵空领域继承后只在半血以下提高闪避', async t => {
  const { a, battle, round } = await scenario(t, 307, ['yinyueyinji'], { bench: true, right: 307, rightMoves: ['jianjiao'] })
  const pet = a.activePet
  assert.ok(has(pet, mark('lingkonglingyu')))
  pet.currentHp = Math.floor(pet.stat.maxHp / 2)
  battle.random = () => 0.5
  await round('yinyueyinji')
  assert.equal(pet.currentHp, Math.floor(pet.stat.maxHp / 2) + Math.floor(pet.stat.maxHp / 4))
  assert.ok(has(pet, mark('yinyueyinji')))
  const bench = a.team[1]
  const full = bench.currentHp
  await round('switch', 'jianjiao')
  assert.equal(bench.currentHp, full)
  assert.equal(has(bench, mark('yinyueyinji')), false)
  assert.ok(has(bench, mark('lingkonglingyu')))
  battle.random = () => 0.9
  await round(undefined, 'jianjiao')
  assert.ok(bench.currentHp < full)
  bench.currentHp = Math.floor(full / 2) - 1
  const low = bench.currentHp
  await round(undefined, 'jianjiao')
  assert.equal(bench.currentHp, low)
})

test('闪避回复35体力，彩虹羽使持有者每次打出暴击扣100体力', async t => {
  const { a, b, battle, round } = await scenario(t, 307, ['caihongyu'], { right: 307, rightMoves: ['jianjiao'] })
  const pet = a.activePet
  const rival = b.activePet
  battle.random = () => 0.5
  await round('caihongyu')
  assert.ok(has(rival, mark('caihongyu')))
  pet.currentHp = Math.floor(pet.stat.maxHp / 2) - 60
  const low = pet.currentHp
  battle.random = () => 0.95
  await round(undefined, 'jianjiao')
  assert.equal(pet.currentHp, low + 35)
  pet.currentHp = pet.stat.maxHp
  rival.currentHp = rival.stat.maxHp
  battle.random = () => 0.5
  await round(undefined, 'jianjiao')
  assert.equal(rival.currentHp, rival.stat.maxHp)
  battle.random = () => 0
  await round(undefined, 'jianjiao')
  assert.equal(rival.currentHp, rival.stat.maxHp - 100)
})

test('灵翼奔袭仅在对手已出招时提升速度', async t => {
  const { a, b, battle, round } = await scenario(t, 307, ['lingyibenxi'], { right: 307, rightMoves: ['yilingjianglin'] })
  battle.random = () => 0.5
  a.currentRage = a.maxRage
  await round('lingyibenxi')
  assert.equal(has(a.activePet, 'stat_stage_spe_up'), false)
  a.currentRage = a.maxRage
  b.currentRage = b.maxRage
  await round('lingyibenxi', 'yilingjianglin')
  assert.equal(has(a.activePet, 'stat_stage_spe_up'), true)
})
