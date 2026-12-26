import assert from 'node:assert/strict'
import { test } from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

function stacks(pet, name) {
  return pet.marks.find(m => m.baseId === mark(name) && m.isActive)?.stack ?? 0
}

test('怒焰爪叠加命中回怒和回合回怒 满怒后储存至100点', async t => {
  const { a, round } = await scenario(t, 303, ['nuyanzhao'])
  a.currentRage = 85
  await round('nuyanzhao')
  // 85 - 15 + 2 × (25 技能 + 15 命中 + 15 回合)
  assert.equal(a.currentRage, 100)
  assert.equal(stacks(a.activePet, 'chucunnuqi'), 80)
  await round()
  assert.equal(stacks(a.activePet, 'chucunnuqi'), 100)
})

test('主动换场移交半数储存怒气 后备精灵依自身回怒规则结算', async t => {
  const { a, round } = await scenario(t, 303, ['huanyan'], { bench: true })
  const outgoing = a.activePet
  a.currentRage = 100
  await round()
  assert.equal(stacks(outgoing, 'chucunnuqi'), 30)
  await round('switch')
  assert.equal(a.currentRage, 100)
  assert.equal(stacks(outgoing, 'chucunnuqi'), 0)
  assert.equal(has(a.activePet, mark('liehuolingyu')), true)
  a.currentRage = 0
  await round()
  assert.equal(a.currentRage, 15)
  a.currentRage = 0
  a.activePet.currentHp = Math.floor((a.activePet.stat.maxHp - 1) / 2)
  await round()
  assert.equal(a.currentRage, 25)
})

test('满怒施放焚火天躯时附加付款前的储存值 回流不再翻倍', async t => {
  async function cast(withReserve) {
    const { a, b, round, battle, close } = await scenario(t, 303, ['fenhuotianqu'], { right: 303, rightMoves: ['huanyan'] })
    battle.random = () => 0.5
    a.currentRage = 100
    if (withReserve) await round()
    const hp = b.activePet.currentHp
    await round('fenhuotianqu')
    // Hit and turn award 60 together. This action also frees the 30 stored points, if present.
    assert.equal(a.currentRage, withReserve ? 90 : 60)
    assert.equal(stacks(a.activePet, 'chucunnuqi'), 0)
    const damage = hp - b.activePet.currentHp
    await close()
    return damage
  }
  const plain = await cast(false)
  assert.equal(await cast(true), plain + 30)
})

test('不灭烈焰重复施放刷新150点护盾 护盾击破后双防保留', async t => {
  const { a, b, round } = await scenario(t, 303, ['bumielieyan'], { right: 303, rightMoves: ['shenhuan'] })
  const pet = a.activePet
  const { def, spd } = pet.stat
  a.currentRage = 100
  await round('bumielieyan')
  await round('bumielieyan')
  assert.equal(stacks(pet, 'bumielieyan'), 150)
  assert.equal(pet.stat.def, def + 70)
  assert.equal(pet.stat.spd, spd + 70)
  a.currentRage = 0
  b.currentRage = 100
  await round(undefined, 'shenhuan')
  assert.equal(stacks(pet, 'bumielieyan'), 0)
  assert.equal(pet.stat.def, def + 70)
  assert.equal(a.currentRage, 100)
})

test('疾火随原精灵保留，后备时不给队友回怒，换回后继续生效', async t => {
  const { a, round } = await scenario(t, 303, ['jihuozhisu'], { bench: true })
  const owner = a.activePet
  a.currentRage = 15
  await round('jihuozhisu')
  a.currentRage = 0
  await round('switch')
  assert.ok(has(owner, mark('jihuo')))
  assert.equal(has(a.activePet, mark('jihuo')), false)
  assert.equal(a.currentRage, 15)
  a.currentRage = 0
  await round('switch')
  assert.equal(a.activePet, owner)
  assert.equal(a.currentRage, 50)
})

test('疾火按三回合回怒 结束后只剩普通回合回怒', async t => {
  const { a, round } = await scenario(t, 303, ['jihuozhisu'])
  a.currentRage = 15
  await round('jihuozhisu')
  assert.equal(a.currentRage, 50)
  assert.equal(has(a.activePet, 'stat_stage_spe_up'), true)
  for (let turn = 0; turn < 2; turn++) {
    a.currentRage = 0
    await round()
    assert.equal(a.currentRage, 50)
  }
  assert.equal(has(a.activePet, mark('jihuo')), false)
  a.currentRage = 0
  await round()
  assert.equal(a.currentRage, 30)
})
