import {
  conditions, contexts, defineEffectState, effect, on, ops, targets, EffectTrigger as T,
  type baseMarkId, type EffectModuleContext, type NativeEffectContext as Frame, type Pet,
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
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx)) ops.addMark(mark(content, 'mark_tengfei'))(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'gain-altitude-on-noncritical-hit', sourceKind: 'petMark' })
export class GainAltitudeOnNoncriticalHit {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (ctx.parent.category === 'Status' || ctx.parent.crit || !conditions.ownerIsSkillTarget(ctx)) return
    targets.ownerPet.apply(ops.addMark(mark(content, 'mark_shengkong')))(ctx)
  }
}

@effect({ id: 'add-15-evasion-per-altitude-and-clear-on-critical-hit', sourceKind: 'petMark' })
export class AltitudeEvasion {
  @on(T.AfterUseSkillCheck)
  static evade(ctx: Frame<T.AfterUseSkillCheck>) {
    const stacks = ctx.read(targets.sourceMark.first())?.stack ?? 0
    if (conditions.ownerIsSkillTarget(ctx)) contexts.skillUse.property('evasion').apply(ops.add(15 * stacks))(ctx)
  }

  @on(T.OnHit)
  static clear(ctx: Frame<T.OnHit>) {
    if (ctx.parent.category !== 'Status' && ctx.parent.crit && conditions.ownerIsSkillTarget(ctx))
      targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'add-20-power-per-altitude', sourceKind: 'skill' })
export class PowerPerAltitude {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx)) ops.addPower(20 * altitude(ctx.parent.pet, content))(ctx, [ctx.parent])
  }
}

@effect({ id: 'restore-5-rage-per-altitude', sourceKind: 'skill' })
export class RagePerAltitude {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const layers = altitude(ctx.parent.pet, content)
    if (layers && conditions.selfUsesSkill(ctx)) ops.addRage(5 * layers)(ctx, [ctx.parent.origin])
  }
}

@effect({ id: 'grant-silver-moon-on-hit', sourceKind: 'skill' })
export class GrantSilverMoon {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx)) ops.addMark(mark(content, 'mark_yinyueyinji'))(ctx, [ctx.parent.pet])
  }
}

const moonTurn = defineEffectState({ id: 'northern-spirit-beasts-community:moon-entry-round', type: 'number', default: -1 })

@effect({ id: 'grant-70-evasion-on-entry-round', sourceKind: 'petMark' })
export class SilverMoonEntry {
  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>) {
    ctx.ops.setEffectState(moonTurn, ctx.parent.battle.currentTurn)
  }

  @on(T.AfterUseSkillCheck)
  static evade(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.ownerIsSkillTarget(ctx) && ctx.getEffectState(moonTurn) === ctx.parent.battle.currentTurn)
      contexts.skillUse.property('evasion').apply(ops.add(70))(ctx)
  }

  @on(T.TurnEnd)
  static expire(ctx: Frame<T.TurnEnd>) {
    if (ctx.getEffectState(moonTurn) >= 0) targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'inflict-rainbow-feather-on-hit', sourceKind: 'skill' })
export class InflictRainbowFeather {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.actualTarget)
      ops.addMark(mark(content, 'mark_caihongyu'))(ctx, [ctx.parent.actualTarget])
  }
}

@effect({ id: 'lose-100-hp-when-dealing-critical-hit', sourceKind: 'petMark' })
export class LoseHpOnOutgoingCritical {
  @on(T.OnCritPostDamage)
  static apply(ctx: Frame<T.OnCritPostDamage>) {
    const owner = ctx.read(targets.ownerPet.first())
    if (owner && ctx.parent.origin.petId === owner.id && ctx.parent.target !== owner)
      ops.dealDamage(100)(ctx, [owner])
  }
}

@effect({ id: 'heal-35-on-dodge', sourceKind: 'petMark' })
export class HealOnDodge {
  @on(T.OnMiss)
  static apply(ctx: Frame<T.OnMiss>) {
    if (conditions.ownerIsSkillTarget(ctx) && ctx.parent.actualTarget !== ctx.parent.pet)
      targets.ownerPet.apply(ops.heal(35))(ctx)
  }
}

@effect({ id: 'grant-sky-domain-on-entry', sourceKind: 'petMark' })
export class GrantSkyDomain {
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.addMark(mark(content, 'mark_lingkonglingyu')))(ctx)
  }

  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    targets.ownerPet.apply(ops.addMark(mark(content, 'mark_lingkonglingyu')))(ctx)
  }
}

@effect({ id: 'add-15-evasion-below-half-hp', sourceKind: 'petMark' })
export class LowHpEvasion {
  @on(T.AfterUseSkillCheck)
  static apply(ctx: Frame<T.AfterUseSkillCheck>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.ownerIsSkillTarget(ctx) && pet.currentHp * 2 < pet.stat.maxHp)
      contexts.skillUse.property('evasion').apply(ops.add(15))(ctx)
  }
}

const consecutive = defineEffectState({ id: 'northern-spirit-beasts-community:air-step-repeated', type: 'number', default: 0 })

@effect({ id: 'grant-air-step-on-nonconsecutive-hit', sourceKind: 'skill' })
export class GrantAirStep {
  @on(T.OnSkillAttempt)
  static record(ctx: Frame<T.OnSkillAttempt>) {
    if (conditions.ownerUsesSkill(ctx))
      ctx.ops.setEffectState(consecutive, conditions.selfUsesSkill(ctx) ? ctx.getEffectState(consecutive) + 1 : 0)
  }

  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.getEffectState(consecutive) === 1)
      ops.addMark(mark(content, 'mark_kongbu'))(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'prevent-and-reflect-35-percent-next-round', sourceKind: 'petMark' })
export class PreventAndReflect {
  @on(T.OnDamageReplacement)
  static prevent(ctx: Frame<T.OnDamageReplacement>) {
    if (conditions.selfBeDamaged(ctx) && conditions.markInCountingRound(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.preventDamageFraction(0.35)(ctx, [ctx.parent])
  }

  @on(T.OnDamagePrevented)
  static reflect(ctx: Frame<T.OnDamagePrevented>) {
    const source = ctx.read(targets.sourceMark.first())
    if (!source || !conditions.selfBeDamaged(ctx)) return
    const ids = source.effects.map(e => JSON.stringify([source.id, e.id]))
    const prevented = (ctx.parent.result?.trace ?? []).reduce(
      (sum, step) => sum + (step.kind === 'prevent' && ids.includes(step.id) ? step.before - step.after : 0), 0,
    )
    if (prevented) targets.damageOriginPet.apply(ops.dealDamage(prevented))(ctx)
  }
}

@effect({ id: 'raise-speed-one-stage-when-moving-second', sourceKind: 'skill' })
export class RaiseSpeedWhenSecond {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>) {
    if (conditions.selfUsesSkill(ctx) && conditions.lastSkillThisTurn(ctx) && !conditions.firstSkillThisTurn(ctx))
      ops.changeStatStage('spe', 1)(ctx, [ctx.parent.pet])
  }
}
