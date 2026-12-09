import assert from 'node:assert/strict'
import test from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

test('生命通道在本击前取对手体力 并把相同数值加到伤害与回复', async t => {
  const { a, b, round, battle } = await scenario(t, 301, ['shengmingtongdao'])
  const pet = a.activePet
  pet.currentHp = Math.ceil(pet.stat.maxHp / 2)
  const before = pet.currentHp
  b.activePet.currentHp = 301
  const drained = Math.floor((b.activePet.currentHp * 13) / 100)
  const hits = []
  battle.registerListener(event => {
    if (event.type === 'DAMAGE' && event.data.target === b.activePet.id) hits.push(event.data.result)
  })
  await round('shengmingtongdao')
  assert.equal(pet.currentHp, before + drained)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].modifiedDamage, hits[0].originalDamage + drained)
})

test('生命复苏只治疗下一只精灵 复苏领域随队友继续生效', async t => {
  const { a, round } = await scenario(t, 301, ['shengmingfusu'], { bench: true })
  const lead = a.activePet
  assert.ok(has(lead, mark('fusulingyu')))
  const reserve = a.team[1]
  reserve.currentHp = 1
  lead.currentHp = Math.ceil(lead.stat.maxHp / 2)
  a.currentRage = 100
  const before = lead.currentHp
  await round('shengmingfusu')
  assert.equal(lead.currentHp, before + Math.floor(lead.stat.maxHp / 4))
  assert.ok(has(lead, mark('shengmingfusu')))
  await round('switch')
  assert.equal(a.activePet, reserve)
  assert.ok(has(reserve, mark('fusulingyu')))
  assert.equal(has(reserve, mark('shengmingfusu')), false)
  const field = Math.floor((reserve.stat.maxHp * 9) / 100)
  assert.equal(reserve.currentHp, 1 + Math.floor(reserve.stat.maxHp / 4) + field)
  const afterSwitch = reserve.currentHp
  await round()
  assert.equal(reserve.currentHp, afterSwitch + field)
})

test('洪流持续三回合 每次在对手身上结算55点伤害', async t => {
  const { b, battle, round } = await scenario(t, 301, ['shengminghongliu'])
  const ticks = []
  battle.registerListener(event => {
    if (event.type === 'DAMAGE' && event.data.damageType === 'Effect' && event.data.target === b.activePet.id)
      ticks.push(event.data.damage)
  })
  await round('shengminghongliu')
  assert.ok(has(b.activePet, mark('hongliu')))
  await round()
  await round()
  assert.equal(has(b.activePet, mark('hongliu')), false)
  await round()
  assert.deepEqual(ticks, [55, 55, 55])
})

test('精华护体前三回合减免物攻 后两回合减免特攻', async t => {
  const { a, battle, round } = await scenario(t, 301, ['jinghuahuti'], {
    right: 301,
    rightMoves: ['tida', 'lvguang'],
  })
  const hits = []
  battle.random = () => 0.5
  battle.registerListener(event => {
    if (event.type === 'DAMAGE' && event.data.target === a.activePet.id) hits.push(event.data.result)
  })
  await round('jinghuahuti')
  for (const move of ['tida', 'lvguang', 'lvguang', 'tida']) {
    a.activePet.currentHp = a.activePet.stat.maxHp
    await round(undefined, move)
  }
  assert.equal(has(a.activePet, mark('jinghuahuti')), false)
  assert.equal(hits.length, 4)
  for (const [i, reduced] of [true, false, true, false].entries()) {
    const { modifiedDamage, originalDamage } = hits[i]
    if (reduced) assert.ok(Math.abs(modifiedDamage - originalDamage / 2) <= 1)
    else assert.equal(modifiedDamage, originalDamage)
  }
})

test('灵目在持有者成功行动时复制异常 待机不触发', async t => {
  const { a, b, battle, round } = await scenario(t, 301, ['lingmu', 'jinghua'], {
    rightOverrides: { species: 'pet_leiyi', ability: 'mark_ability_leishen', emblem: 'mark_emblem_juexing' },
    rightMoves: ['skill_leiji'],
  })
  battle.random = () => 0.5
  a.currentRage = 100
  await round('lingmu')
  assert.ok(has(a.activePet, mark('yichangfankui')))
  await round(undefined, 'skill_leiji')
  assert.ok(has(a.activePet, 'mark_mabi'))
  assert.equal(has(b.activePet, 'mark_mabi'), false)
  await round('jinghua')
  assert.ok(has(b.activePet, 'mark_mabi'))
})

test('目灵受到非致死伤害降至13%以下时 按最大体力的13%回复', async t => {
  const { a, b, battle, round } = await scenario(t, 301, ['jinghua'], { rightMoves: ['skill_lizhua'] })
  const heals = []
  const hits = []
  battle.random = () => 0.5
  battle.registerListener(event => {
    if (event.type === 'HEAL' && event.data.target === a.activePet.id) heals.push(event.data.amount)
    if (event.type === 'DAMAGE' && event.data.target === a.activePet.id) hits.push(event.data.damage)
  })
  await round(undefined, 'skill_lizhua')
  const pet = a.activePet
  assert.ok(hits[0] > 0)
  pet.currentHp = hits[0] + 1
  b.currentRage = 100
  await round(undefined, 'skill_lizhua')
  assert.deepEqual(heals, [Math.floor((pet.stat.maxHp * 13) / 100), Math.floor((pet.stat.maxHp * 9) / 100)])
})

test('生命激流在半血以上无附效 半血以下只结算一次65点吸收', async t => {
  const { a, b, battle, round } = await scenario(t, 301, ['shengmingjiliu'])
  a.currentRage = 100
  const heals = []
  const hits = []
  battle.registerListener(event => {
    if (event.type === 'HEAL' && event.data.target === a.activePet.id) heals.push(event.data.amount)
    if (event.type === 'DAMAGE' && event.data.target === b.activePet.id) hits.push(event.data.result)
  })
  await round('shengmingjiliu')
  assert.deepEqual(heals, [])
  b.activePet.currentHp = b.activePet.stat.maxHp
  a.activePet.currentHp = Math.ceil(a.activePet.stat.maxHp / 2) - 1
  await round('shengmingjiliu')
  assert.deepEqual(heals, [65])
  assert.deepEqual(
    hits.map(hit => hit.modifiedDamage - hit.originalDamage),
    [0, 65],
  )
})

test('生命倒流只在半血以上扣65点体力并另回15点怒气', async t => {
  const { a, b, battle, round } = await scenario(t, 301, ['shengmingdaoliu'])
  const gains = []
  battle.registerListener(event => {
    if (event.type === 'RAGE_CHANGE' && event.data.player === a.id && event.data.reason === 'effect')
      gains.push(event.data.after - event.data.before)
  })
  a.currentRage = 40
  await round('shengmingdaoliu')
  assert.equal(a.activePet.currentHp, a.activePet.stat.maxHp - 65)
  assert.deepEqual(gains, [15])
  a.activePet.currentHp = Math.floor(a.activePet.stat.maxHp / 2)
  b.activePet.currentHp = b.activePet.stat.maxHp
  await round('shengmingdaoliu')
  assert.deepEqual(gains, [15])
})
