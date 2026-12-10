import {
  conditions,
  contexts,
  defineCodeEffect,
  defineEffectState,
  effect,
  EffectTrigger as T,
  on,
  ops,
  targets,
  type baseMarkId,
  type EffectModuleContext,
  type MarkInstance,
  type NativeEffectContext as Frame,
  type Pet,
} from '@arcadia-eternity/content-sdk'

function localMark(content: EffectModuleContext, name: string) {
  const mark = content.marks.get(content.id(name) as baseMarkId)
  if (!mark) throw new Error('Missing mark ' + name)
  return mark
}

function bloodShield(mark: MarkInstance) {
  return (
    mark.baseId === 'northern-spirit-beasts-community:mark_xueyi' ||
    mark.baseId === 'joseph-community:mark_xueyi'
  )
}

function drowning(pet?: Pet) {
  return pet?.marks.some(mark => mark.baseId === 'mark_nishui' && mark.isActive && !mark.isSuppressed)
}

function payHp(ctx: Frame, amount: number) {
  const pet = ctx.read(targets.ownerPet.first())
  if (!pet || pet.currentHp <= amount) return false
  if (amount > 0) targets.ownerPet.property('currentHp').apply(ops.add(-amount))(ctx)
  return true
}

@effect({ id: 'pay-50-hp-for-extra-special-attack', sourceKind: 'skill' })
export class PayHpForExtraSpecialAttack {
  @on(T.BeforeHit)
  static boost(ctx: Frame<T.BeforeHit>) {
    if (!conditions.selfUsesSkill(ctx) || ctx.parent.pet.currentHp <= 50) return
    if (drowning(ctx.read(targets.opponentActive.first())) || conditions.chance(50)(ctx)) {
      payHp(ctx, 50)
      ops.changeStatStage('spa', 1)(ctx, [ctx.parent.pet])
    }
  }
}

@effect({ id: 'create-or-refill-blood-shield', sourceKind: 'skill' })
export class CreateOrRefillBloodShield {
  @on(T.OnHit)
  static cast(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (!conditions.selfUsesSkill(ctx)) return
    const pet = ctx.parent.pet
    const shield = pet.marks.find(mark => mark.isActive && bloodShield(mark))
    if (shield) {
      payHp(ctx, Math.floor(pet.currentHp * 3 / 10))
      // Keep the same instance: destroying a blood shield first would set its owner to 1 HP.
      const difference = pet.currentHp - shield.stack
      if (difference > 0) ops.addStacks(difference)(ctx, [shield])
      if (difference < 0) ops.consumeStacks(-difference)(ctx, [shield])
    } else {
      ops.addMark(localMark(content, 'mark_xueyi'), { stack: pet.currentHp })(ctx, [pet])
    }
  }
}

@effect({ id: 'hold-overflow-and-end-at-one-hp', sourceKind: 'petMark' })
export class HoldOverflowAndEndAtOneHp {
  @on(T.Shield)
  static absorbOverflow(ctx: Frame<T.Shield>) {
    if (!conditions.selfBeDamaged(ctx)) return
    const shield = ctx.read(targets.sourceMark.first())
    if (shield && ctx.parent.damageResult > shield.stack)
      ops.preventDamage({ amount: ctx.parent.damageResult - shield.stack })(ctx, [ctx.parent])
  }

  @on(T.OnMarkDestroy)
  static end(ctx: Frame<T.OnMarkDestroy>) {
    const owner = ctx.read(targets.ownerPet.first())
    if (owner && owner.currentHp > 1) targets.ownerPet.property('currentHp').apply(ops.assign(1))(ctx)
  }
}

@effect({ id: 'block-critical-damage-with-blood-shield', sourceKind: 'petMark', priority: 50 })
export class BlockCriticalDamageWithBloodShield {
  @on(T.OnDamageReplacement)
  static block(ctx: Frame<T.OnDamageReplacement>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.crit &&
      ctx.parent.target.marks.some(mark => mark.isActive && !mark.isSuppressed && bloodShield(mark)))
      ops.preventDamage()(ctx, [ctx.parent])
  }
}

@effect({ id: 'fill-rage-at-one-hp', sourceKind: 'petMark' })
export class FillRageAtOneHp {
  static create({ id }: EffectModuleContext) {
    return defineCodeEffect({
      id: id('fill-rage-at-one-hp'),
      sourceKind: 'petMark',
      triggers: [T.OnDamage, T.OnRemoveMark, T.OnOwnerSwitchIn, T.OnBattleStart, T.AfterSkillHits, T.TurnEnd],
      apply(ctx) {
        if (!conditions.ownerIsActive(ctx)) return
        const pet = ctx.read(targets.ownerPet.first())
        if (pet?.currentHp === 1 && pet.owner && pet.owner.currentRage < pet.owner.maxRage)
          ops.addRage(pet.owner.maxRage - pet.owner.currentRage)(ctx, [pet.owner])
      },
    })
  }
}

@effect({ id: 'pay-35-hp-for-50-power', sourceKind: 'skill' })
export class PayHpForPower {
  @on(T.BeforeHit)
  static boost(ctx: Frame<T.BeforeHit>) {
    if (conditions.selfUsesSkill(ctx) && payHp(ctx, 35)) ops.addPower(50)(ctx, [ctx.parent])
  }
}

function paidDamage(content: EffectModuleContext, id: string, cost: number, change: { percent: number; delta: number }) {
  const paid = defineEffectState({ id: content.id(`${id}-paid`), type: 'boolean', default: false })
  return defineCodeEffect({
    id: content.id(id),
    sourceKind: 'skill',
    triggers: [T.BeforeHit, T.OnBeforeCalculateDamage],
    apply(ctx) {
      if (!conditions.selfUsesSkill(ctx)) return
      if (ctx.trigger === T.BeforeHit) {
        ctx.ops.setEffectState(paid, payHp(ctx, cost))
      } else if (ctx.parent.origin.trigger !== 'effect' && ctx.getEffectState(paid)) {
        ops.modifyDamage(change)(ctx, [ctx.parent])
      }
    },
  })
}

@effect({ id: 'pay-45-hp-for-60-damage', sourceKind: 'skill' })
export class PayHpForFlatDamage {
  static create(content: EffectModuleContext) {
    return paidDamage(content, 'pay-45-hp-for-60-damage', 45, { percent: 0, delta: 60 })
  }
}

@effect({ id: 'add-hit-against-drowning', sourceKind: 'skill' })
export class AddHitAgainstDrowning {
  @on(T.BeforeMultiHit)
  static hit(ctx: Frame<T.BeforeMultiHit>) {
    if (conditions.selfUsesSkill(ctx) && drowning(ctx.parent.actualTarget))
      ops.addMultihitResult(1)(ctx, [ctx.parent])
  }
}

@effect({ id: 'pay-55-hp-for-65-percent-damage', sourceKind: 'skill' })
export class PayHpForPercentDamage {
  static create(content: EffectModuleContext) {
    return paidDamage(content, 'pay-55-hp-for-65-percent-damage', 55, { percent: 65, delta: 0 })
  }
}

@effect({ id: 'pay-65-hp-for-75-crit', sourceKind: 'skill' })
export class PayHpForCriticalChance {
  @on(T.AfterUseSkillCheck)
  static boost(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.selfUsesSkill(ctx) && payHp(ctx, 65)) ops.addCritRate(75)(ctx, [ctx.parent])
  }
}

@effect({ id: 'add-one-fifth-max-hp-damage', sourceKind: 'skill' })
export class AddOneFifthMaxHpDamage {
  @on(T.OnBeforeCalculateDamage)
  static boost(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: 0, delta: Math.floor(pet.stat.maxHp / 5) })(ctx, [ctx.parent])
  }
}

@effect({ id: 'fill-rage-pay-actual-gain', sourceKind: 'skill' })
export class FillRagePayActualGain {
  @on(T.OnHit)
  static cast(ctx: Frame<T.OnHit>) {
    if (!conditions.selfUsesSkill(ctx)) return
    const player = ctx.parent.origin
    const before = player.currentRage
    ops.addRage(player.maxRage - before)(ctx, [player])
    const gained = player.currentRage - before
    if (gained > 0) ops.dealDamage(gained)(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'grant-tide-on-entry', sourceKind: 'petMark' })
export class GrantTideOnEntry {
  static create(content: EffectModuleContext) {
    const tide = localMark(content, 'mark_chaoxilingyu')
    return defineCodeEffect({
      id: content.id('grant-tide-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      apply(ctx) {
        if (!conditions.ownerIsActive(ctx)) return
        const pet = ctx.read(targets.ownerPet.first())
        if (pet && !pet.marks.some(mark => mark.isActive && mark.baseId === tide.id))
          ops.addMark(tide)(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'add-40-damage-below-half-hp', sourceKind: 'petMark' })
export class AddDamageBelowHalfHp {
  @on(T.OnBeforeCalculateDamage)
  static boost(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const cast = contexts.nearestSkillUse(ctx)
    if (cast && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect' && cast.pet.currentHp * 2 < cast.pet.stat.maxHp)
      ops.modifyDamage({ percent: 0, delta: 40 })(ctx, [ctx.parent])
  }
}
