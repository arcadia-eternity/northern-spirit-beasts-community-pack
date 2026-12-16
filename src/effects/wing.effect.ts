import {
  conditions,
  contexts,
  defineEffectState,
  effect,
  ops,
  targets,
  EffectTrigger as T,
  type baseMarkId,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
  defineCodeEffect,
  numberParam,
} from '@arcadia-eternity/content-sdk'

function mark(content: EffectModuleContext, id: string) {
  const qualified = content.id(id) as baseMarkId
  const value = content.marks.get(qualified)
  if (!value) throw new Error('Missing mark: ' + qualified)
  return value
}

function altitude(pet: Pet, content: EffectModuleContext) {
  return pet.marks.find(m => m.baseId === content.id('mark_shengkong') && m.isActive && !m.isSuppressed)?.stack ?? 0
}

@effect({ id: 'grant-ascent-on-hit', sourceKind: 'skill' })
export class GrantAscentOnHit {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-ascent-on-hit'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(mark(content, 'mark_tengfei'))),
    })
  }
}

@effect({ id: 'gain-altitude-on-noncritical-hit', sourceKind: 'petMark' })
export class GainAltitudeOnNoncriticalHit {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('gain-altitude-on-noncritical-hit'),
      sourceKind: 'petMark',
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_shengkong') }],
      apply(ctx) {
        if (ctx.parent.category === 'Status' || ctx.parent.crit || !conditions.ownerIsSkillTarget(ctx)) return
        targets.ownerPet.apply(ops.addMark(mark(content, 'mark_shengkong')))(ctx)
      },
    })
  }
}

@effect({ id: 'add-15-evasion-per-altitude-and-clear-on-critical-hit', sourceKind: 'petMark' })
export class AltitudeEvasion {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-15-evasion-per-altitude-and-clear-on-critical-hit'),
      sourceKind: 'petMark',
      triggers: [T.AfterUseSkillCheck, T.OnHit],
      markRelations: [{ operation: 'remove', target: 'self', markId: content.id('mark_shengkong') }],
      operations: ['add', { operation: 'removeMark', target: 'self' }],
      apply(ctx) {
        if (ctx.trigger === T.AfterUseSkillCheck) return AltitudeEvasion.evade(ctx)
        if (ctx.trigger === T.OnHit) return AltitudeEvasion.clear(ctx)
      },
    })
  }

  static evade(ctx: Frame<T.AfterUseSkillCheck>) {
    const stacks = ctx.read(targets.sourceMark.first())?.stack ?? 0
    if (conditions.ownerIsSkillTarget(ctx)) contexts.skillUse.property('evasion').apply(ops.add(15 * stacks))(ctx)
  }

  static clear(ctx: Frame<T.OnHit>) {
    if (ctx.parent.category !== 'Status' && ctx.parent.crit && conditions.ownerIsSkillTarget(ctx))
      targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'add-20-power-per-altitude', sourceKind: 'skill' })
export class PowerPerAltitude {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-20-power-per-altitude'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: ['addPower'],
      markRelations: [{ operation: 'check', target: 'self', markId: content.id('mark_shengkong') }],
      apply(ctx) {
        if (conditions.selfUsesSkill(ctx)) ops.addPower(20 * altitude(ctx.parent.pet, content))(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'restore-5-rage-per-altitude', sourceKind: 'skill' })
export class RagePerAltitude {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('restore-5-rage-per-altitude'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'addRage', target: 'selfPlayer' }],
      markRelations: [{ operation: 'check', target: 'self', markId: content.id('mark_shengkong') }],
      apply(ctx) {
        const layers = altitude(ctx.parent.pet, content)
        if (layers && conditions.selfUsesSkill(ctx)) ops.addRage(5 * layers)(ctx, [ctx.parent.origin])
      },
    })
  }
}

@effect({ id: 'grant-silver-moon-on-hit', sourceKind: 'skill' })
export class GrantSilverMoon {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-silver-moon-on-hit'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(mark(content, 'mark_yinyueyinji'))),
    })
  }
}

const moonTurn = defineEffectState({
  id: 'northern-spirit-beasts-community:moon-entry-round',
  type: 'number',
  default: -1,
})

@effect({ id: 'grant-70-evasion-on-entry-round', sourceKind: 'petMark' })
export class SilverMoonEntry {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-70-evasion-on-entry-round'),
      sourceKind: 'petMark',
      triggers: [T.OnOwnerSwitchIn, T.AfterUseSkillCheck, T.TurnEnd],
      operations: ['add', { operation: 'removeMark', target: 'self' }],
      apply(ctx) {
        if (ctx.trigger === T.OnOwnerSwitchIn) return SilverMoonEntry.enter(ctx)
        if (ctx.trigger === T.AfterUseSkillCheck) return SilverMoonEntry.evade(ctx)
        if (ctx.trigger === T.TurnEnd) return SilverMoonEntry.expire(ctx)
      },
    })
  }

  static enter(ctx: Frame<T.OnOwnerSwitchIn>) {
    ctx.ops.setEffectState(moonTurn, ctx.parent.battle.currentTurn)
  }

  static evade(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.ownerIsSkillTarget(ctx) && ctx.getEffectState(moonTurn) === ctx.parent.battle.currentTurn)
      contexts.skillUse.property('evasion').apply(ops.add(70))(ctx)
  }

  static expire(ctx: Frame<T.TurnEnd>) {
    if (ctx.getEffectState(moonTurn) >= 0) targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'inflict-rainbow-feather-on-hit', sourceKind: 'skill' })
export class InflictRainbowFeather {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('inflict-rainbow-feather-on-hit'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, 'mark_caihongyu'))),
    })
  }
}

@effect({ id: 'lose-100-hp-when-dealing-critical-hit', sourceKind: 'petMark' })
export class LoseHpOnOutgoingCritical {
  static create(content: EffectModuleContext) {
    const damage = numberParam({ default: 100, role: 'damage' })
    return defineCodeEffect({
      id: content.id('lose-100-hp-when-dealing-critical-hit'),
      sourceKind: 'petMark',
      triggers: [T.OnCritPostDamage],
      parameters: { damage },
      operations: [{ operation: 'dealDamage', target: 'self', parameters: { damage } }],
      apply(ctx) {
        const owner = ctx.read(targets.ownerPet.first())
        if (owner && ctx.parent.origin.petId === owner.id && ctx.parent.target !== owner) {
          ops.dealDamage(damage)(ctx, [owner])
        }
      },
    })
  }
}

@effect({ id: 'heal-35-on-dodge', sourceKind: 'petMark' })
export class HealOnDodge {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('heal-35-on-dodge'),
      sourceKind: 'petMark',
      triggers: [T.OnMiss],
      when: ctx => conditions.ownerIsSkillTarget(ctx) && ctx.parent.actualTarget !== ctx.parent.pet,
      apply: targets.ownerPet.apply(ops.heal(35)),
    })
  }
}

@effect({ id: 'grant-sky-domain-on-entry', sourceKind: 'petMark' })
export class GrantSkyDomain {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-sky-domain-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_lingkonglingyu') }],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return GrantSkyDomain.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return GrantSkyDomain.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.addMark(mark(content, 'mark_lingkonglingyu')))(ctx)
  }

  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    targets.ownerPet.apply(ops.addMark(mark(content, 'mark_lingkonglingyu')))(ctx)
  }
}

@effect({ id: 'add-15-evasion-below-half-hp', sourceKind: 'petMark' })
export class LowHpEvasion {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-15-evasion-below-half-hp'),
      sourceKind: 'petMark',
      triggers: [T.AfterUseSkillCheck],
      operations: ['add'],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (pet && conditions.ownerIsSkillTarget(ctx) && pet.currentHp * 2 < pet.stat.maxHp)
          contexts.skillUse.property('evasion').apply(ops.add(15))(ctx)
      },
    })
  }
}

const consecutive = defineEffectState({
  id: 'northern-spirit-beasts-community:air-step-repeated',
  type: 'number',
  default: 0,
})

@effect({ id: 'grant-air-step-on-nonconsecutive-hit', sourceKind: 'skill' })
export class GrantAirStep {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-air-step-on-nonconsecutive-hit'),
      sourceKind: 'skill',
      triggers: [T.OnSkillAttempt, T.OnHit],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_kongbu') }],
      apply(ctx) {
        if (ctx.trigger === T.OnSkillAttempt) return GrantAirStep.record(ctx)
        if (ctx.trigger === T.OnHit) return GrantAirStep.apply(ctx, content)
      },
    })
  }

  static record(ctx: Frame<T.OnSkillAttempt>) {
    if (conditions.ownerUsesSkill(ctx))
      ctx.ops.setEffectState(consecutive, conditions.selfUsesSkill(ctx) ? ctx.getEffectState(consecutive) + 1 : 0)
  }

  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.getEffectState(consecutive) === 1)
      ops.addMark(mark(content, 'mark_kongbu'))(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'prevent-and-reflect-35-percent-next-round', sourceKind: 'petMark' })
export class PreventAndReflect {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('prevent-and-reflect-35-percent-next-round'),
      sourceKind: 'petMark',
      triggers: [T.OnDamageReplacement, T.OnDamagePrevented],
      operations: ['preventDamageFraction', 'dealDamage'],
      apply(ctx) {
        if (ctx.trigger === T.OnDamageReplacement) return PreventAndReflect.prevent(ctx)
        if (ctx.trigger === T.OnDamagePrevented) return PreventAndReflect.reflect(ctx)
      },
    })
  }

  static prevent(ctx: Frame<T.OnDamageReplacement>) {
    if (conditions.selfBeDamaged(ctx) && conditions.markInCountingRound(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.preventDamageFraction(0.35)(ctx, [ctx.parent])
  }

  static reflect(ctx: Frame<T.OnDamagePrevented>) {
    const source = ctx.read(targets.sourceMark.first())
    if (!source || !conditions.selfBeDamaged(ctx)) return
    const ids = source.effects.map(e => JSON.stringify([source.id, e.id]))
    const prevented = (ctx.parent.result?.trace ?? []).reduce(
      (sum, step) => sum + (step.kind === 'prevent' && ids.includes(step.id) ? step.before - step.after : 0),
      0,
    )
    if (prevented) targets.damageOriginPet.apply(ops.dealDamage(prevented))(ctx)
  }
}

@effect({ id: 'raise-speed-one-stage-when-moving-second', sourceKind: 'skill' })
export class RaiseSpeedWhenSecond {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('raise-speed-one-stage-when-moving-second'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      when: ctx =>
        Boolean(
          conditions.selfUsesSkill(ctx) && conditions.lastSkillThisTurn(ctx) && !conditions.firstSkillThisTurn(ctx),
        ),
      apply: targets.ownerPet.apply(ops.changeStatStage('spe', 1)),
    })
  }
}
