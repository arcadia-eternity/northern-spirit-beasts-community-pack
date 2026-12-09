import {
  conditions, damagePoints, defineCodeEffect, defineEffectState, effect, numberParam, on, ops,
  selectFrom, stageDelta, targets, EffectTrigger as T, type baseMarkId, type EffectModuleContext,
  type NativeEffectContext as Frame, type Pet,
} from '@arcadia-eternity/content-sdk'

function markPrototype(content: EffectModuleContext, name: string, local = true) {
  const id = local ? content.id(name) : name
  const prototype = content.marks.get(id as baseMarkId)
  if (!prototype) throw new Error('Unknown mark ' + id)
  return prototype
}

function grantOnHit(content: EffectModuleContext, id: string, mark: string, self: boolean, local = true) {
  return defineCodeEffect({
    id: content.id(id),
    sourceKind: 'skill',
    triggers: [T.OnHit],
    apply(ctx) {
      const target = self ? ctx.parent.pet : ctx.parent.actualTarget
      if (target && conditions.selfUsesSkill(ctx)) ops.addMark(markPrototype(content, mark, local))(ctx, [target])
    },
  })
}

@effect({ id: 'apply-next-round-attack-drops', sourceKind: 'skill' })
export class ApplyAttackDrops {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'apply-next-round-attack-drops', 'mark_nuyi', false)
  }
}

@effect({ id: 'lower-both-attacks-next-round', sourceKind: 'petMark' })
export class LowerBothAttacks {
  @on(T.TurnStart)
  static lower(ctx: Frame<T.TurnStart>) {
    if (!conditions.ownerIsActive(ctx) || !conditions.markInCountingRound(ctx)) return
    targets.ownerPet.apply(ops.changeStatStage('atk', -1))(ctx)
    targets.ownerPet.apply(ops.changeStatStage('spa', -1))(ctx)
    targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'increase-damage-against-weakened-target', sourceKind: 'skill' })
export class DamageAgainstWeakened {
  @on(T.OnBeforeCalculateDamage)
  static increase(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (!conditions.selfUsesSkill(ctx) || ctx.parent.origin.trigger === 'effect') return
    if (ctx.parent.target.marks.some(mark =>
      mark.isActive && !mark.isSuppressed && mark.baseId.startsWith('stat_stage_') && mark.baseId.endsWith('_down')))
      ops.modifyDamage({ percent: 50, delta: 0 })(ctx, [ctx.parent])
  }
}

const wasFull = defineEffectState({ id: 'northern-spirit-beasts-community:pre-hit-full-hp', type: 'boolean', default: false })
@effect({ id: 'stun-more-often-against-full-hp', sourceKind: 'skill' })
export class StunFullHp {
  static create(content: EffectModuleContext) {
    const base = numberParam({ default: 20, tags: ['skill_effect_probability'] })
    const full = numberParam({ default: 35, tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('stun-more-often-against-full-hp'), sourceKind: 'skill',
      parameters: { base, full }, triggers: [T.BeforeHit, T.OnHit],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!target || !conditions.selfUsesSkill(ctx)) return
        if (ctx.trigger === T.BeforeHit) ctx.ops.setEffectState(wasFull, target.currentHp === target.stat.maxHp)
        else if (conditions.chance(ctx.getEffectState(wasFull) ? full : base)(ctx))
          ops.addMark(markPrototype(content, 'mark_hunmi', false))(ctx, [target])
      },
    })
  }
}

@effect({ id: 'grant-earth-moon-armor', sourceKind: 'skill' })
export class GrantEarthMoonArmor {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'grant-earth-moon-armor', 'mark_diyuehujia', true)
  }
}

const absorbed = defineEffectState({ id: 'northern-spirit-beasts-community:round-absorbed-damage', type: 'number', default: 0 })
@effect({ id: 'absorb-65-attack-damage-per-round', sourceKind: 'petMark' })
export class EarthMoonArmor {
  @on(T.TurnStart)
  static reset(ctx: Frame<T.TurnStart>) { ctx.ops.setEffectState(absorbed, 0) }

  @on(T.OnDamageReplacement)
  static protect(ctx: Frame<T.OnDamageReplacement>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect') {
      const budget = 65 - ctx.getEffectState(absorbed)
      if (budget > 0) ops.preventDamagePoints(damagePoints(budget))(ctx, [ctx.parent])
    }
  }

  @on(T.OnDamagePrevented)
  static record(ctx: Frame<T.OnDamagePrevented>) {
    if (!conditions.selfBeDamaged(ctx)) return
    const armor = ctx.read(targets.sourceMark.first())
    if (!armor) return
    const keys = armor.effects.map(entry => JSON.stringify([armor.id, entry.id]))
    const prevented = (ctx.parent.result?.trace ?? []).reduce((sum, step) =>
      step.kind === 'prevent' && keys.includes(step.id) ? sum + step.before - step.after : sum, 0)
    ctx.ops.setEffectState(absorbed, ctx.getEffectState(absorbed) + prevented)
  }
}

const consecutive = defineEffectState({ id: 'northern-spirit-beasts-community:ground-collapse-attempts', type: 'number', default: 0 })
@effect({ id: 'apply-ground-collapse-on-nonconsecutive-use', sourceKind: 'skill' })
export class GroundCollapse {
  @on(T.OnSkillAttempt)
  static count(ctx: Frame<T.OnSkillAttempt>) {
    if (conditions.ownerUsesSkill(ctx))
      ctx.ops.setEffectState(consecutive, conditions.selfUsesSkill(ctx) ? ctx.getEffectState(consecutive) + 1 : 0)
  }

  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (target && conditions.selfUsesSkill(ctx) && ctx.getEffectState(consecutive) === 1)
      ops.addMark(markPrototype(content, 'mark_dixian'))(ctx, [target])
  }
}

@effect({ id: 'grant-next-round-moon-armor', sourceKind: 'skill' })
export class GrantMoonArmor {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'grant-next-round-moon-armor', 'mark_yuelinghujia', true)
  }
}

@effect({ id: 'reduce-next-round-incoming-damage-60-percent', sourceKind: 'petMark' })
export class NextRoundMoonArmor {
  @on(T.OnBeforeCalculateDamage)
  static reduce(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && conditions.markInCountingRound(ctx))
      ops.modifyDamage({ percent: -60, delta: 0 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'apply-strong-bleed', sourceKind: 'skill' })
export class StrongBleed {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'apply-strong-bleed', 'mark_qiangliliuxie', false, false)
  }
}

const stats = ['atk', 'def', 'spa', 'spd', 'spe'] as const
function stageOf(pet: Pet, stat: typeof stats[number]) {
  const prefix = 'stat_stage_' + stat
  return pet.marks.reduce((sum, m) =>
    !m.isActive || m.isSuppressed ? sum : sum + (m.baseId === prefix + '_up' ? m.stack : m.baseId === prefix + '_down' ? -m.stack : 0), 0)
}

@effect({ id: 'sacrifice-hp-to-weaken-highest-two-stats', sourceKind: 'skill' })
export class SacrificeForWeakening {
  @on(T.BeforeHit)
  static weaken(ctx: Frame<T.BeforeHit>) {
    const { pet, actualTarget: target } = ctx.parent
    if (!target || !conditions.selfUsesSkill(ctx) || pet.currentHp * 5 < pet.stat.maxHp) return
    const targetStat = selectFrom([target]).first()
    const highest = stats.map(stat => ({ stat, value: ctx.read(targetStat.attribute(stat)) ?? 0 }))
      .sort((a, b) => b.value - a.value).slice(0, 2)
    targets.ownerPet.property('currentHp').apply(ops.assign(1))(ctx)
    for (const { stat } of highest) {
      const delta = -2 - stageOf(target, stat)
      if (delta < 0) ops.changeStatStage(stat, stageDelta(delta))(ctx, [target])
    }
  }
}

@effect({ id: 'raise-defenses-after-critical-hit', sourceKind: 'petMark' })
export class RaiseDefensesAfterCriticalHit {
  @on(T.OnDamage)
  static raise(ctx: Frame<T.OnDamage>) {
    if (!ctx.parent.crit || ctx.parent.origin.trigger === 'effect' || !conditions.selfBeDamaged(ctx)) return
    targets.ownerPet.apply(ops.changeStatStage('def', 1))(ctx)
    targets.ownerPet.apply(ops.changeStatStage('spd', 1))(ctx)
  }
}

@effect({ id: 'grant-earth-shield-field-on-entry', sourceKind: 'petMark' })
export class GrantEarthShieldField {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-earth-shield-field-on-entry'), sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      apply(ctx) {
        if (!conditions.ownerIsActive(ctx)) return
        const field = markPrototype(content, 'mark_didunlingyu')
        const pet = ctx.read(targets.ownerPet.first())
        if (pet && !pet.marks.some(m => m.isActive && m.baseId === field.id))
          ops.addMark(field)(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'reduce-incoming-damage-15-percent-below-half', sourceKind: 'petMark' })
export class EarthShieldField {
  @on(T.OnBeforeCalculateDamage)
  static reduce(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const pet = ctx.parent.target
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && pet.currentHp * 2 < pet.stat.maxHp)
      ops.modifyDamage({ percent: -15, delta: 0 })(ctx, [ctx.parent])
  }
}
