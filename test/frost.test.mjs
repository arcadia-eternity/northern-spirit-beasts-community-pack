import assert from 'node:assert/strict'
import test from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

test('灵沁只在当回合没有受到伤害时回怒 寒霜领域随队友换场继承', async t => {
  const { a, battle, round } = await scenario(t, 304, ['zhihan'], { bench: true })
  const pet = a.activePet
  assert.ok(has(pet, mark('hanshuanglingyu')))
  const gains = []
  battle.registerListener(event => {
    if (event.type === 'RAGE_CHANGE' && event.data.player === a.id && event.data.reason === 'effect')
      gains.push(event.data.after - event.data.before)
  })
  a.currentRage = 20
  await round('zhihan')
  assert.deepEqual(gains, [10])
  await round(undefined, 'skill_lizhua')
  assert.ok(pet.currentHp < pet.stat.maxHp)
  assert.deepEqual(gains, [10])
  await round('switch')
  assert.ok(has(a.activePet, mark('hanshuanglingyu')))
  await round()
  assert.deepEqual(gains, [10])
})

test('寒冰血刺首次施加强力流血 再次命中才回复50点', async t => {
  const { a, b, battle, round } = await scenario(t, 304, ['hanbingxueci'], {
    rightMoves: ['skill_paida'],
    rightOverrides: { species: 'pet_dilante', ability: 'mark_ability_zhongjie', emblem: 'mark_emblem_zhuiji' },
  })
  battle.random = () => 0.5
  a.activePet.currentHp = 100
  a.currentRage = 100
  await round('hanbingxueci')
  assert.ok(has(b.activePet, 'mark_qiangliliuxie'))
  assert.equal(a.activePet.currentHp, 100)
  b.activePet.currentHp = b.activePet.stat.maxHp
  await round('hanbingxueci')
  assert.equal(a.activePet.currentHp, 150)
})

test('沁灵之息按清除的速度弱化等级回复7%体力 保留物攻强化', async t => {
  const { a, b, round } = await scenario(t, 304, ['zhihan', 'qinlingzhixi'], { right: 304, rightMoves: ['rulvbobing'] })
  a.currentRage = b.currentRage = 100
  await round('zhihan', 'rulvbobing')
  await round(undefined, 'rulvbobing')
  const pet = a.activePet
  assert.equal(pet.marks.find(m => m.baseId === 'stat_stage_spe_down').stack, 2)
  pet.currentHp = 100
  await round('qinlingzhixi')
  assert.equal(pet.currentHp, 100 + Math.floor(pet.stat.maxHp * 14 / 100))
  assert.ok(has(pet, 'stat_stage_atk_up'))
  assert.equal(has(pet, 'stat_stage_spe_down'), false)
})

test('冻伤使寒冰锥的本击增加100点固伤并保证沁灵之影强化速度', async t => {
  const { a, b, battle, round } = await scenario(t, 304, ['hanfengcigu', 'hanbingzhui', 'qinlingzhiying'])
  a.currentRage = 100
  battle.random = () => 0.55
  const hits = []
  battle.registerListener(event => {
    if (event.type === 'DAMAGE' && event.data.target === b.activePet.id && event.data.damageType === 'Special')
      hits.push(event.data.damage)
  })
  await round('hanbingzhui')
  await round('hanfengcigu')
  assert.ok(has(b.activePet, 'mark_dongshang'))
  b.activePet.currentHp = b.activePet.stat.maxHp
  await round('hanbingzhui')
  assert.equal(hits.length, 2)
  assert.equal(hits[1], hits[0] + 100)
  b.activePet.currentHp = b.activePet.stat.maxHp
  await round('qinlingzhiying')
  assert.ok(has(a.activePet, 'stat_stage_spe_up'))
})

test('沁灵冻结在单项强化超过两级时无视30%概率 灵沁独立免疫冰冻', async t => {
  const { a, b, battle, round, close } = await scenario(t, 304, ['qinlingdongjie', 'qinlingjuexing'], {
    rightMoves: ['skill_qili'],
  })
  battle.random = () => 0.55
  a.currentRage = b.currentRage = 100
  await round('qinlingjuexing', 'skill_qili')
  await round('qinlingjuexing', 'skill_qili')
  await round('qinlingdongjie', 'skill_qili')
  assert.equal(has(b.activePet, 'mark_bingdong'), false)
  await round('qinlingdongjie')
  assert.ok(has(b.activePet, 'mark_bingdong'))
  await close()
  const mirror = await scenario(t, 304, ['zhihan'], { right: 304, rightMoves: ['qinlingdongjie'] })
  mirror.battle.random = () => 0.1
  mirror.b.currentRage = 100
  await mirror.round(undefined, 'qinlingdongjie')
  assert.ok(mirror.a.activePet.currentHp < mirror.a.activePet.stat.maxHp)
  assert.equal(has(mirror.a.activePet, 'mark_bingdong'), false)
})

test('天寒地冻保留至对手选招 仅降低下一次技能的优先级', async t => {
  const { a, b, battle, round } = await scenario(t, 304, ['tianhandidong', 'zhihan'], {
    right: 304, rightMoves: ['zhihan'], leftOverrides: { level: 70 },
  })
  const order = []
  battle.registerListener(event => { if (event.type === 'SKILL_USE') order.push(event.data.user) })
  a.currentRage = b.currentRage = 100
  await round('tianhandidong')
  assert.ok(has(b.activePet, mark('tianhandidong')))
  await round()
  assert.ok(has(b.activePet, mark('tianhandidong')))
  order.length = 0
  await round('zhihan', 'zhihan')
  assert.deepEqual(order, [a.activePet.id, b.activePet.id])
  assert.equal(has(b.activePet, mark('tianhandidong')), false)
  order.length = 0
  await round('zhihan', 'zhihan')
  assert.deepEqual(order, [b.activePet.id, a.activePet.id])
})

test('血脉冻结阻止五回合内的恢复 到期后恢复生效', async t => {
  // The skill heals from cleared stages, so create two fresh debuffs during the battle.
  const attack = await scenario(t, 304, ['xuemaidongjie', 'rulvbobing'], {
    right: 304, rightMoves: ['qinlingzhixi'],
  })
  attack.a.currentRage = attack.b.currentRage = 100
  await attack.round('xuemaidongjie')
  const pet = attack.b.activePet
  assert.ok(has(pet, mark('xuemaidongjie')))
  await attack.round('rulvbobing')
  pet.currentHp = 100
  await attack.round(undefined, 'qinlingzhixi')
  assert.equal(pet.currentHp, 100)
  await attack.round('rulvbobing')
  await attack.round()
  assert.equal(has(pet, mark('xuemaidongjie')), false)
  await attack.round(undefined, 'qinlingzhixi')
  assert.equal(pet.currentHp, 100 + Math.floor(pet.stat.maxHp * 7 / 100))
})
