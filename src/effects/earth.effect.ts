import { combatStats, boosts, drops } from './stat-stages'
import {
  conditions,
  damagePoints,
  defineCodeEffect,
  defineEffectState,
  effect,
  numberParam,
  ops,
  selectFrom,
  stageDelta,
  targets,
  EffectTrigger as T,
  type baseMarkId,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
  contexts,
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
    when: conditions.selfUsesSkill,
    apply: (self ? targets.ownerPet : targets.skillTarget).apply(ops.addMark(markPrototype(content, mark, local))),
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
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('lower-both-attacks-next-round'),
      sourceKind: 'petMark',
      triggers: [T.TurnStart],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'atk', direction: 'down' },
        { operation: 'changeStatStage', target: 'self', stat: 'spa', direction: 'down' },
        { operation: 'removeMark', target: 'self' },
      ],
      apply(ctx) {
        if (!conditions.ownerIsActive(ctx) || !conditions.markInCountingRound(ctx)) return
        targets.ownerPet.apply(ops.changeStatStage('atk', -1))(ctx)
        targets.ownerPet.apply(ops.changeStatStage('spa', -1))(ctx)
        targets.sourceMark.apply(ops.removeMark())(ctx)
      },
    })
  }
}

@effect({ id: 'increase-damage-against-weakened-target', sourceKind: 'skill' })
export class DamageAgainstWeakened {
  static create(content: EffectModuleContext) {
    const damagePercent = numberParam({ default: 50, role: 'damagePercent' })
    return defineCodeEffect({
      id: content.id('increase-damage-against-weakened-target'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: drops }],
      parameters: { damagePercent },
      operations: [{ operation: 'modifyDamage', parameters: { damagePercent } }],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx) || ctx.parent.origin.trigger === 'effect') return
        if (
          ctx.parent.target.marks.some(
            mark =>
              mark.isActive &&
              !mark.isSuppressed &&
              mark.baseId.startsWith('stat_stage_') &&
              mark.baseId.endsWith('_down'),
          )
        )
          ops.modifyDamage({ percent: damagePercent, delta: 0 })(ctx, [ctx.parent])
      },
    })
  }
}

const wasFull = defineEffectState({
  id: 'northern-spirit-beasts-community:pre-hit-full-hp',
  type: 'boolean',
  default: false,
})
@effect({ id: 'stun-more-often-against-full-hp', sourceKind: 'skill' })
export class StunFullHp {
  static create(content: EffectModuleContext) {
    const base = numberParam({ default: 20, markId: 'mark_hunmi', tags: ['skill_effect_probability'] })
    const full = numberParam({ default: 35, markId: 'mark_hunmi', tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('stun-more-often-against-full-hp'),
      sourceKind: 'skill',
      parameters: { base, full },
      triggers: [T.BeforeHit, T.OnHit],
      operations: [
        { operation: 'addMark', target: 'skillTarget', parameters: { triggerChance: base } },
        { operation: 'addMark', target: 'skillTarget', parameters: { triggerChance: full } },
      ],
      markRelations: [{ operation: 'add', target: 'skillTarget', markId: 'mark_hunmi' }],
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

const absorbed = defineEffectState({
  id: 'northern-spirit-beasts-community:round-absorbed-damage',
  type: 'number',
  default: 0,
})
@effect({ id: 'absorb-65-attack-damage-per-round', sourceKind: 'petMark' })
export class EarthMoonArmor {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('absorb-65-attack-damage-per-round'),
      sourceKind: 'petMark',
      triggers: [T.TurnStart, T.OnDamageReplacement, T.OnDamagePrevented],
      operations: ['preventDamagePoints'],
      apply(ctx) {
        if (ctx.trigger === T.TurnStart) return EarthMoonArmor.reset(ctx)
        if (ctx.trigger === T.OnDamageReplacement) return EarthMoonArmor.protect(ctx)
        if (ctx.trigger === T.OnDamagePrevented) return EarthMoonArmor.record(ctx)
      },
    })
  }

  static reset(ctx: Frame<T.TurnStart>) {
    ctx.ops.setEffectState(absorbed, 0)
  }

  static protect(ctx: Frame<T.OnDamageReplacement>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect') {
      const budget = 65 - ctx.getEffectState(absorbed)
      if (budget > 0) ops.preventDamagePoints(damagePoints(budget))(ctx, [ctx.parent])
    }
  }

  static record(ctx: Frame<T.OnDamagePrevented>) {
    if (!conditions.selfBeDamaged(ctx)) return
    const armor = ctx.read(targets.sourceMark.first())
    if (!armor) return
    const keys = armor.effects.map(entry => JSON.stringify([armor.id, entry.id]))
    const prevented = (ctx.parent.result?.trace ?? []).reduce(
      (sum, step) => (step.kind === 'prevent' && keys.includes(step.id) ? sum + step.before - step.after : sum),
      0,
    )
    ctx.ops.setEffectState(absorbed, ctx.getEffectState(absorbed) + prevented)
  }
}

const consecutive = defineEffectState({
  id: 'northern-spirit-beasts-community:ground-collapse-attempts',
  type: 'number',
  default: 0,
})
@effect({ id: 'apply-ground-collapse-on-nonconsecutive-use', sourceKind: 'skill' })
export class GroundCollapse {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('apply-ground-collapse-on-nonconsecutive-use'),
      sourceKind: 'skill',
      triggers: [T.OnSkillAttempt, T.OnHit],
      operations: [{ operation: 'addMark', target: 'skillTarget' }],
      markRelations: [{ operation: 'add', target: 'skillTarget', markId: content.id('mark_dixian') }],
      apply(ctx) {
        if (ctx.trigger === T.OnSkillAttempt) return GroundCollapse.count(ctx)
        if (ctx.trigger === T.OnHit) return GroundCollapse.apply(ctx, content)
      },
    })
  }

  static count(ctx: Frame<T.OnSkillAttempt>) {
    if (conditions.ownerUsesSkill(ctx))
      ctx.ops.setEffectState(consecutive, conditions.selfUsesSkill(ctx) ? ctx.getEffectState(consecutive) + 1 : 0)
  }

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
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('reduce-next-round-incoming-damage-60-percent'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx =>
        Boolean(
          conditions.selfBeDamaged(ctx) &&
          ctx.parent.origin.trigger !== 'effect' &&
          conditions.markInCountingRound(ctx),
        ),
      apply: contexts.damage.apply(ops.modifyDamage({ percent: -60, delta: 0 })),
    })
  }
}

@effect({ id: 'apply-strong-bleed', sourceKind: 'skill' })
export class StrongBleed {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'apply-strong-bleed', 'mark_qiangliliuxie', false, false)
  }
}

function stageOf(pet: Pet, stat: (typeof combatStats)[number]) {
  const prefix = 'stat_stage_' + stat
  return pet.marks.reduce(
    (sum, m) =>
      !m.isActive || m.isSuppressed
        ? sum
        : sum + (m.baseId === prefix + '_up' ? m.stack : m.baseId === prefix + '_down' ? -m.stack : 0),
    0,
  )
}

@effect({ id: 'sacrifice-hp-to-weaken-highest-two-stats', sourceKind: 'skill' })
export class SacrificeForWeakening {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('sacrifice-hp-to-weaken-highest-two-stats'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: [...boosts, ...drops] }],
      operations: [
        'assign',
        ...combatStats.map(
          stat => ({ operation: 'changeStatStage', target: 'skillTarget', stat, direction: 'down' }) as const,
        ),
      ],
      apply(ctx) {
        const { pet, actualTarget: target } = ctx.parent
        if (!target || !conditions.selfUsesSkill(ctx) || pet.currentHp * 5 < pet.stat.maxHp) return
        const targetStat = selectFrom([target]).first()
        const highest = combatStats
          .map(stat => ({ stat, value: ctx.read(targetStat.attribute(stat)) ?? 0 }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 2)
        targets.ownerPet.property('currentHp').apply(ops.assign(1))(ctx)
        for (const { stat } of highest) {
          const delta = -2 - stageOf(target, stat)
          if (delta < 0) ops.changeStatStage(stat, stageDelta(delta))(ctx, [target])
        }
      },
    })
  }
}

@effect({ id: 'raise-defenses-after-critical-hit', sourceKind: 'petMark' })
export class RaiseDefensesAfterCriticalHit {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('raise-defenses-after-critical-hit'),
      sourceKind: 'petMark',
      triggers: [T.OnDamage],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'def', direction: 'up' },
        { operation: 'changeStatStage', target: 'self', stat: 'spd', direction: 'up' },
      ],
      apply(ctx) {
        if (!ctx.parent.crit || ctx.parent.origin.trigger === 'effect' || !conditions.selfBeDamaged(ctx)) return
        targets.ownerPet.apply(ops.changeStatStage('def', 1))(ctx)
        targets.ownerPet.apply(ops.changeStatStage('spd', 1))(ctx)
      },
    })
  }
}

@effect({ id: 'grant-earth-shield-field-on-entry', sourceKind: 'petMark' })
export class GrantEarthShieldField {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-earth-shield-field-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [
        { operation: 'check', target: 'self', markId: content.id('mark_didunlingyu') },
        { operation: 'add', target: 'self', markId: content.id('mark_didunlingyu') },
      ],
      apply(ctx) {
        if (!conditions.ownerIsActive(ctx)) return
        const field = markPrototype(content, 'mark_didunlingyu')
        const pet = ctx.read(targets.ownerPet.first())
        if (pet && !pet.marks.some(m => m.isActive && m.baseId === field.id)) ops.addMark(field)(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'reduce-incoming-damage-15-percent-below-half', sourceKind: 'petMark' })
export class EarthShieldField {
  static create(content: EffectModuleContext) {
    const damagePercent = numberParam({ default: -15, role: 'damagePercent' })
    return defineCodeEffect({
      id: content.id('reduce-incoming-damage-15-percent-below-half'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      parameters: { damagePercent },
      operations: [{ operation: 'modifyDamage', parameters: { damagePercent } }],
      apply(ctx) {
        const pet = ctx.parent.target
        if (
          conditions.selfBeDamaged(ctx) &&
          ctx.parent.origin.trigger !== 'effect' &&
          pet.currentHp * 2 < pet.stat.maxHp
        )
          ops.modifyDamage({ percent: damagePercent, delta: 0 })(ctx, [ctx.parent])
      },
    })
  }
}
