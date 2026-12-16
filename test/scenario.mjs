import assert from 'node:assert/strict'
import { after, before } from 'node:test'
import { randomBytes } from 'node:crypto'
import { prepareSandboxContent } from '@arcadia-eternity/battle/sandbox/effects'
import { browserSandboxStartup } from '@arcadia-eternity/battle/sandbox'
import { resolveEnvironmentMechanics, resolveEnvironmentBattleOptions } from '@arcadia-eternity/const'
import {
  AttackTargetOpinion,
  cancelled,
  nextTurn,
  prepareContentPack,
  setGlobalLogger,
} from '@arcadia-eternity/content-sdk/testing'

export const ns = 'northern-spirit-beasts-community:'
export const skill = name => ns + 'skill_' + name
export const mark = name => ns + 'mark_' + name
export let project
let sandbox

function runtimeId() {
  return randomBytes(16).toString('base64url').slice(0, 21)
}

before(
  async () => {
    project = await prepareContentPack(process.cwd(), { environmentId: 'baseline' })
    sandbox = await prepareSandboxContent(project.environment.sandbox, {
      skillParameters: project.effectiveRules.skillParameters,
      catalogMs: browserSandboxStartup.catalogMs,
    })
  },
  { timeout: 600000 },
)
after(async () => {
  sandbox?.dispose()
  await project?.dispose()
})
setGlobalLogger({ debug() {}, info() {}, warn() {}, error() {} })

// Base skill IDs may be supplied verbatim. Local moves use their pinyin or qualified ID.
function resolveMove(name) {
  return name.includes(':') || name.startsWith('skill_') ? name : skill(name)
}
export async function scenario(t, formId, leftMoves, options = {}) {
  const players = project.defaultPlayers()
  function equip(member, num, moves, overrides = {}) {
    if (!num) {
      Object.assign(member, {
        name: '休咻', species: 'pet_xiuxiu', ability: 'mark_ability_yanhuo', emblem: 'mark_emblem_nuhuo',
        skills: (moves ?? ['skill_qili', 'skill_lizhua']).map(resolveMove), ...overrides,
      })
      return
    }
    const species = project.environment.data.species.find(p => p.num === num && p.id.startsWith(ns))
    assert.ok(species, String(num))
    Object.assign(member, {
      species: species.id, name: species.id, ability: species.ability[0], emblem: species.emblem[0],
      skills: moves ? moves.map(resolveMove) : species.learnable_skills.slice(0, 4).map(s => s.skill_id),
      ...overrides,
    })
  }
  equip(players[0].team[0], formId, leftMoves, options.leftOverrides)
  equip(players[1].team[0], options.right, options.rightMoves, options.rightOverrides)
  for (const [index, bench] of [options.bench, options.rightBench].entries()) {
    if (!bench) continue
    const member = { ...players[index].team[0], id: undefined }
    equip(member, typeof bench === 'number' ? bench : 0)
    players[index].team.push(member)
  }
  for (const player of players) {
    project.assertTeam(player.team)
    player.id = runtimeId()
    for (const pet of player.team) pet.id = runtimeId()
  }
  const rules = project.effectiveRules
  const { allowFaintSwitch, individualValues, enhancement } = resolveEnvironmentMechanics(rules)
  const enhancementActive = enhancement.mode === 'active'
  const parsed = sandbox.content.parsePlayers(players, { individualValueMax: individualValues.max, enhancementActive })
  const { timerConfig } = resolveEnvironmentBattleOptions(rules)
  sandbox.beginSession()
  const battle = sandbox.content.createBattle(parsed[0], parsed[1], {
    ...options.battleOptions, allowFaintSwitch, enhancementActive, matchups: rules.matchups,
    rngSeed: 'northern-beasts-' + formId, timerConfig: timerConfig ?? { enabled: false },
  })
  const failures = []
  battle.registerListener(event => {
    if (['EFFECT_APPLY_FAIL', 'ERROR'].includes(event.type)) failures.push(event)
  })
  const running = battle.startBattle().catch(cancelled)
  let closed = false
  async function close() {
    if (closed) return
    closed = true
    try {
      await battle.cleanup()
      await running
      assert.deepEqual(failures, [])
    } finally {
      sandbox.endSession()
    }
  }
  t.after(close)
  await battle.waitForInputReady()
  const { playerA: a, playerB: b } = battle
  function select(player, name) {
    if (name === undefined) {
      // Hold the other side idle in this scenario; the normal selector only offers a pass
      // when no skill is available. Restrict this selection window, then clear it.
      player.setDisabledSelections(player.getAvailableSkills())
      return { type: 'do-nothing', player: player.id }
    }
    if (name === 'switch') {
      const replacement = player.team.find(pet => pet !== player.activePet && pet.isAlive)
      assert.ok(replacement)
      return { type: 'switch-pet', player: player.id, pet: replacement.id }
    }
    const move = player.activePet.skills.find(s => s.baseId === resolveMove(name))
    assert.ok(move, name)
    return {
      type: 'use-skill',
      player: player.id,
      skill: move.id,
      target: move.base.target ?? AttackTargetOpinion.opponent,
    }
  }
  async function round(left, right) {
    const next = nextTurn(battle)
    for (const [player, name] of [
      [a, left],
      [b, right],
    ]) {
      const action = select(player, name)
      assert.equal(battle.setSelection(action), true, JSON.stringify(action))
    }
    await next
    for (const [player, name] of [[a, left], [b, right]]) {
      if (name === undefined) player.setDisabledSelections([])
    }
  }
  return { a, b, battle, round, close }
}
export const has = (pet, id) => pet.marks.some(m => m.baseId === id && m.isActive)

