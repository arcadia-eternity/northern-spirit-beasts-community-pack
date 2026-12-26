import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// The pinned singles SDK cannot run doubles. Set ARCADIA_WORKSPACE to a built Arcadia checkout.
const root = process.env.ARCADIA_WORKSPACE
const load = (pkg, entry, specifier) =>
  import(root ? pathToFileURL(resolve(root, 'packages', pkg, 'dist', entry + '.js')) : '@arcadia-eternity/' + specifier)
const { prepareContentPack, setGlobalLogger } = await load('content-dev', 'testing', 'content-sdk/testing')
const { prepareSandboxContent } = await load('battle', 'sandbox-effects', 'battle/sandbox/effects')
const {
  BattleStartPhase,
  TurnContext,
  UseSkillContext,
  SkillPhase,
  EffectTrigger,
  addTurnRage,
  RageContext,
  changeRage,
  SwitchPetPhase,
  SwitchPetContext,
} = await load('battle', 'engine', 'battle/engine')
const ns = 'northern-spirit-beasts-community:'
let project, sandbox
before(async () => {
  setGlobalLogger({ debug() {}, info() {}, warn() {}, error: console.error })
  project = await prepareContentPack(process.cwd(), { environmentId: 'baseline' })
  sandbox = await prepareSandboxContent(project.environment.sandbox, {
    skillParameters: project.effectiveRules.skillParameters,
  })
})
after(async () => {
  sandbox?.dispose()
  await project?.dispose()
})

// Identical stats and unrelated abilities isolate the effect under test.
function setup(t, { move, mark, holder = 'rear' } = {}) {
  sandbox.beginSession()
  const stats = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
  const id = name => name.padEnd(21, '_')
  const member = (name, skill = 'skill_qili') => ({
    id: id(name),
    name,
    species: 'pet_dilan',
    skills: [skill],
    level: 100,
    nature: 'Hardy',
    ivs: stats,
    evs: stats,
  })
  const [a, b] = sandbox.content.parsePlayers([
    { name: 'A', team: [member('front'), member('rear', move ? ns + 'skill_' + move : undefined), member('reserve')] },
    { name: 'B', team: [member('target'), member('partner')] },
  ])
  const battle = sandbox.content.createBattle(a, b, {
    format: 'doubles',
    rngSeed: 201,
    timerConfig: { enabled: false },
    opening: mark ? { pets: { [id(holder)]: { marks: [{ baseId: ns + 'mark_' + mark }] } } } : undefined,
  })
  const failures = []
  battle.registerListener(event => {
    if (['EFFECT_APPLY_FAIL', 'ERROR'].includes(event.type)) failures.push(event)
  })
  t.after(async () => {
    await battle.cleanup()
    sandbox.endSession()
    assert.deepEqual(failures, [])
  })
  assert.equal(battle.format, 'doubles', 'Use a doubles-capable engine via ARCADIA_WORKSPACE')
  const [front, rear, reserve] = a.team
  const [target, partner] = b.team
  const turn = new TurnContext(battle)
  const run = phase => assert.equal(battle.phaseManager.run(phase).success, true)
  run(new BattleStartPhase(battle))
  function cast(pet = rear) {
    const skill = pet.skills[0]
    const use = new UseSkillContext(turn, pet.owner, pet, skill.target, skill)
    use.hitOverrides.push({ willHit: true, priority: 1000 })
    run(new SkillPhase(use))
    assert.ok(use.landedHitCount > 0)
    return use
  }
  return { front, rear, reserve, target, partner, battle, turn, run, cast }
}

for (const [frontRage, rearRage, power] of [
  [20, 80, 140],
  [80, 40, 90],
]) {
  test('幻空火读取副位支付前的怒气 ' + rearRage, t => {
    const { front, rear, cast } = setup(t, { move: 'huankonghuo' })
    front.currentRage = frontRage
    rear.currentRage = rearRage
    assert.equal(cast().power, power)
  })
}

test('灵脉只补满剩一点体力的副位，尊重自己的怒气上限', t => {
  const { front, rear, battle, turn } = setup(t, { mark: 'ability_lingmai' })
  rear.owner.rageAttributes(rear).setMaxRage(85)
  rear.currentHp = 1
  battle.applyEffects(turn, EffectTrigger.TurnEnd)
  assert.deepEqual([front.currentRage, rear.currentRage], [20, 85])
})

const stored = pet => pet.marks.find(m => m.isActive && m.baseId === ns + 'mark_chucunnuqi')?.stack ?? 0

test('灵幻在副位存入溢出怒气，仅为持有者回流', t => {
  const { front, rear, turn } = setup(t, { mark: 'ability_linghuan' })
  rear.currentRage = 90
  addTurnRage(turn)
  assert.deepEqual([front.currentRage, rear.currentRage, stored(front), stored(rear)], [35, 100, 0, 20])
  changeRage(new RageContext(turn, front, 'effect', 'reduce', 10))
  assert.deepEqual([front.currentRage, stored(rear)], [25, 20])
  changeRage(new RageContext(turn, rear, 'effect', 'reduce', 30))
  assert.deepEqual([front.currentRage, rear.currentRage, stored(rear)], [25, 90, 0])
})

test('灵幻在副位主动换场时把半数储怒交给原位置的换入者', t => {
  const { front, rear, reserve, turn, run } = setup(t, { mark: 'ability_linghuan' })
  rear.currentRage = 90
  addTurnRage(turn)
  assert.equal(stored(rear), 20)
  run(new SwitchPetPhase(new SwitchPetContext(turn, rear.owner, reserve, rear)))
  assert.deepEqual([front.currentRage, reserve.currentRage, stored(rear)], [35, 90, 0])
})
