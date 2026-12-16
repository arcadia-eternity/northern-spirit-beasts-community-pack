import assert from 'node:assert/strict'
import { test } from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

function strikesOn(battle, pet) {
  const hits = []
  battle.registerListener(message => {
    if (message.type === 'DAMAGE' && message.data.target === pet.id && message.data.result.origin.trigger === 'skill')
      hits.push(message.data)
  })
  return hits
}

test('血衣再用扣三成当前体力并重新充满 破盾时剩1体力且回满怒气', async t => {
  const { a, b, battle, round } = await scenario(t, 302, ['xueyi'], { bench: true })
  t.mock.method(battle, 'random', () => 0.5)
  const pet = a.activePet
  const shield = () => pet.marks.find(m => m.baseId === mark('xueyi') && m.isActive)
  pet.currentHp = 10
  a.currentRage = 100
  await round('xueyi')
  assert.equal(shield()?.stack, 10)
  const shieldId = shield().id
  await round('xueyi')
  assert.equal(shield()?.id, shieldId)
  assert.equal(shield()?.stack, 7)
  assert.equal(pet.currentHp, 7)
  await round('switch')
  assert.equal(pet.currentHp, 7)
  assert.equal(has(a.activePet, mark('xueyi')), false)
  await round('switch')
  assert.equal(a.activePet, pet)
  assert.equal(shield()?.id, shieldId)
  assert.equal(shield()?.stack, 7)
  const hits = strikesOn(battle, pet)
  b.currentRage = 100
  await round(undefined, 'skill_lizhua')
  assert.equal(hits.length, 1)
  assert.ok(hits[0].result.modifiedDamage > 7)
  assert.equal(hits[0].result.shieldAbsorbed, 7)
  assert.equal(hits[0].damage, 0)
  assert.equal(shield()?.baseId, undefined)
  assert.equal(pet.currentHp, 1)
  assert.equal(a.currentRage, a.maxRage)
})

test('灵脉在血衣存在时抵挡暴击且不消耗护盾', async t => {
  const { a, battle, round } = await scenario(t, 302, ['xueyi'])
  const pet = a.activePet
  const hits = strikesOn(battle, pet)
  t.mock.method(battle, 'random', () => 0)
  await round('xueyi', 'skill_lizhua')
  assert.equal(hits[0]?.isCrit, true)
  assert.equal(hits[0]?.damage, 0)
  assert.equal(pet.marks.find(m => m.baseId === mark('xueyi'))?.stack, pet.stat.maxHp)
})

test('溺水目标保证凝血支付50点体力升两级特攻 喷涌命中两次', async t => {
  const { a, b, battle, round } = await scenario(t, 302, ['xueyong', 'ningxue', 'penyong'], {
    rightMoves: ['skill_qiaoda'],
    rightOverrides: { species: 'pet_shugenshizhe', ability: 'mark_ability_jianqiang', emblem: 'mark_emblem_shupi' },
    battleOptions: { combineMultihitPower: false },
  })
  t.mock.method(battle, 'random', () => 0.7)
  a.currentRage = 100
  const pet = a.activePet
  const hp = pet.currentHp
  await round('xueyong')
  assert.ok(has(b.activePet, 'mark_nishui'))
  await round('ningxue')
  assert.equal(pet.currentHp, hp - 50)
  assert.equal(pet.marks.find(m => m.baseId === 'stat_stage_spa_up')?.stack, 2)
  b.activePet.currentHp = b.activePet.stat.maxHp
  const hits = strikesOn(battle, b.activePet)
  await round('penyong')
  assert.equal(hits[0]?.result.origin.hitCount, 2)
})

test('血脉扩散只在能支付45体力时附加60伤害 潮汐领域可传给队友', async t => {
  const { a, b, battle, round } = await scenario(t, 302, ['xuemaikuosan'], { bench: true, right: 302 })
  t.mock.method(battle, 'random', () => 0.5)
  const pet = a.activePet
  const hits = strikesOn(battle, b.activePet)
  assert.ok(has(pet, mark('chaoxilingyu')))
  a.currentRage = 100
  pet.currentHp = 45
  await round('xuemaikuosan')
  assert.equal(pet.currentHp, 45)
  b.activePet.currentHp = b.activePet.stat.maxHp
  pet.currentHp = 46
  await round('xuemaikuosan')
  assert.equal(pet.currentHp, 1)
  assert.equal(hits[1].result.modifiedDamage - hits[0].result.modifiedDamage, 60)
  await round('switch')
  assert.ok(has(a.activePet, mark('chaoxilingyu')))
})

test('血脉逆流只消耗技能支付怒气后实际回复的数值', async t => {
  const { a, round } = await scenario(t, 302, ['xuemainiliu'])
  a.currentRage = 60
  const hp = a.activePet.currentHp
  await round('xuemainiliu')
  assert.equal(a.currentRage, a.maxRage)
  assert.equal(hp - a.activePet.currentHp, a.maxRage - 50)
})
