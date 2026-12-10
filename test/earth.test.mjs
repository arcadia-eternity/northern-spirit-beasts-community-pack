import assert from 'node:assert/strict'
import { test } from 'node:test'
import { has, mark, scenario } from './scenario.mjs'

function stage(pet, stat, sign) {
  return pet.marks.find(m => m.isActive && m.baseId === 'stat_stage_' + stat + '_' + sign)?.stack ?? 0
}

test('奴役在次回合开始时弱化双攻 地震只对弱化目标增加50%伤害', async t => {
  const { a, b, battle, round } = await scenario(t, 306, ['dizhen', 'nuyi'])
  battle.random = () => 0.5
  const opponent = b.activePet
  opponent.currentHp = 5000
  await round('dizhen')
  const normal = 5000 - opponent.currentHp
  await round('nuyi')
  assert.ok(has(opponent, mark('nuyi')))
  assert.equal(stage(opponent, 'atk', 'down'), 0)
  const before = opponent.currentHp
  a.currentRage = 100
  await round('dizhen')
  assert.equal(stage(opponent, 'atk', 'down'), 1)
  assert.equal(stage(opponent, 'spa', 'down'), 1)
  assert.ok(Math.abs(before - opponent.currentHp - normal * 1.5) <= 1)
})

test('地陷下回合阻止攻击 连续使用不刷新 改用其他技能后可以重新施加', async t => {
  const { a, b, battle, round } = await scenario(t, 306, ['dixian', 'dihu'])
  battle.random = () => 0.5
  b.activePet.currentHp = 5000
  await round('dixian', 'skill_lizhua')
  assert.ok(a.activePet.currentHp < a.activePet.stat.maxHp)
  assert.ok(has(b.activePet, mark('dixian')))
  const hp = a.activePet.currentHp
  await round('dixian', 'skill_lizhua')
  assert.equal(a.activePet.currentHp, hp)
  assert.equal(has(b.activePet, mark('dixian')), false)
  await round('dihu')
  await round('dixian')
  assert.ok(has(b.activePet, mark('dixian')))
})

test('地月护甲的65点由两段伤害共用 每回合重置 三回合后消失', async t => {
  const { a, b, battle, round } = await scenario(t, 306, ['diyuehujia'], {
    rightMoves: ['skill_shuangrenzhan'],
    rightOverrides: { species: 'pet_kaluote', ability: 'mark_ability_renyi', emblem: 'mark_emblem_renzhe' },
  })
  battle.random = () => 0.5
  a.activePet.currentHp = 5000
  await round(undefined, 'skill_shuangrenzhan')
  const baseline = 5000 - a.activePet.currentHp
  assert.ok(baseline > 0)
  await round('diyuehujia')
  for (let i = 0; i < 2; i++) {
    b.currentRage = 100
    const before = a.activePet.currentHp
    await round(undefined, 'skill_shuangrenzhan')
    assert.equal(before - a.activePet.currentHp, Math.max(0, baseline - 65))
  }
  assert.equal(has(a.activePet, mark('diyuehujia')), false)
})

test('地盾领域随换场继承 严格低于半血时减伤15%', async t => {
  const { a, battle, round } = await scenario(t, 306, ['dihu'], { bench: true })
  battle.random = () => 0.5
  assert.ok(has(a.activePet, mark('didunlingyu')))
  await round('switch')
  assert.ok(has(a.activePet, mark('didunlingyu')))
  const hp = Math.ceil(a.activePet.stat.maxHp / 2)
  a.activePet.currentHp = hp
  await round(undefined, 'skill_lizhua')
  const normal = hp - a.activePet.currentHp
  a.activePet.currentHp = hp - 1
  await round(undefined, 'skill_lizhua')
  assert.ok(Math.abs(hp - 1 - a.activePet.currentHp - normal * 0.85) <= 1)
})

test('月灵牺牲以20%为界 按实际能力排名弱化至两级', async t => {
  const { a, b, battle, round } = await scenario(t, 306, ['yuelingxisheng'])
  battle.random = () => 0.5
  const pet = a.activePet
  const foe = b.activePet
  const threshold = Math.ceil(pet.stat.maxHp / 5)
  pet.currentHp = threshold - 1
  await round('yuelingxisheng', 'skill_qili')
  assert.equal(pet.currentHp, threshold - 1)
  const highest = ['atk', 'def', 'spa', 'spd', 'spe'].sort((x, y) => foe.actualStat[y] - foe.actualStat[x]).slice(0, 2)
  pet.currentHp = threshold
  await round('yuelingxisheng')
  assert.equal(pet.currentHp, 1)
  for (const stat of highest) assert.equal(stage(foe, stat, 'down'), 2, stat)
})

test('强震波按命中前满血判定 掘地突袭保底并施加强力流血', async t => {
  const { a, b, battle, round } = await scenario(t, 306, ['qiangzhenbo', 'juedituxi'], {
    leftOverrides: { level: 60 },
    rightMoves: ['skill_paida'],
    rightOverrides: { species: 'pet_dilante', ability: 'mark_ability_zhongjie', emblem: 'mark_emblem_zhuiji' },
  })
  battle.random = () => 0.3
  a.currentRage = 100
  b.activePet.currentHp -= 1
  await round('qiangzhenbo')
  assert.equal(has(b.activePet, 'mark_hunmi'), false)
  b.activePet.currentHp = b.activePet.stat.maxHp
  a.currentRage = 100
  await round('qiangzhenbo')
  assert.ok(has(b.activePet, 'mark_hunmi'))
  const hp = b.activePet.stat.maxHp
  b.activePet.currentHp = hp
  a.currentRage = 100
  await round('juedituxi')
  assert.ok(has(b.activePet, 'mark_qiangliliuxie'))
  assert.equal(hp - b.activePet.currentHp, 150)
})

test('灵月在受到暴击后提升双防 山崩地裂仅在下一回合减伤60%', async t => {
  const { a, b, battle, round } = await scenario(t, 306, ['shanbengdilie'], { rightMoves: ['skill_lizhua'] })
  battle.random = () => 0.01
  await round(undefined, 'skill_lizhua')
  assert.equal(stage(a.activePet, 'def', 'up'), 1)
  assert.equal(stage(a.activePet, 'spd', 'up'), 1)
  battle.random = () => 0.5
  a.currentRage = 100
  a.activePet.currentHp = b.activePet.currentHp = 5000
  await round('shanbengdilie', 'skill_lizhua')
  const normal = 5000 - a.activePet.currentHp
  assert.ok(has(a.activePet, mark('yuelinghujia')))
  const before = a.activePet.currentHp
  await round(undefined, 'skill_lizhua')
  assert.ok(Math.abs(before - a.activePet.currentHp - normal * 0.4) <= 1)
  assert.equal(has(a.activePet, mark('yuelinghujia')), false)
})
