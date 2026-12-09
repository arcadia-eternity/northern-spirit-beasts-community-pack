import {
  conditions,
  defineCodeEffect,
  defineEffectState,
  effect,
  on,
  ops,
  targets,
  EffectTrigger as T,
  type NativeEffectContext as Frame,
  type EffectModuleContext,
  type baseMarkId,
} from '@arcadia-eternity/content-sdk'

function prototype(content: EffectModuleContext, name: string) {
  const mark = content.marks.get(content.id(name) as baseMarkId)
  if (!mark) throw new Error('Missing mark: ' + name)
  return mark
}

function grantOnHit(content: EffectModuleContext, behavior: string, mark: string) {
  return defineCodeEffect({
    id: content.id(behavior),
    sourceKind: 'skill',
    triggers: [T.OnHit],
    apply(ctx) {
      if (conditions.selfUsesSkill(ctx) && ctx.parent.actualTarget)
        ops.addMark(prototype(content, mark))(ctx, [ctx.parent.actualTarget])
    },
  })
}

@effect({ id: 'inflict-wuli', sourceKind: 'skill' })
export class InflictWeakness {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'inflict-wuli', 'mark_wuli')
  }
}

@effect({ id: 'inflict-hongliu', sourceKind: 'skill' })
export class InflictTorrent {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'inflict-hongliu', 'mark_hongliu')
  }
}

@effect({ id: 'grant-jinghuahuti', sourceKind: 'skill' })
export class GrantWard {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'grant-jinghuahuti', 'mark_jinghuahuti')
  }
}

@effect({ id: 'grant-shengmingfusu', sourceKind: 'skill' })
export class GrantRecovery {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'grant-shengmingfusu', 'mark_shengmingfusu')
  }
}

@effect({ id: 'grant-yichangfankui', sourceKind: 'skill' })
export class GrantStatusEcho {
  static create(content: EffectModuleContext) {
    return grantOnHit(content, 'grant-yichangfankui', 'mark_yichangfankui')
  }
}

@effect({ id: 'reduce-outgoing-attack-damage-25-percent', sourceKind: 'petMark' })
export class ReduceOutgoingDamage {
  @on(T.OnBeforeCalculateDamage)
  static reduce(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: -25, delta: 0 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'take-55-damage-at-turn-end', sourceKind: 'petMark' })
export class TurnEndDamage {
  @on(T.TurnEnd)
  static tick(ctx: Frame<T.TurnEnd>) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.dealDamage(55))(ctx)
  }
}

@effect({ id: 'halve-physical-then-special-damage', sourceKind: 'petMark' })
export class PhasedWard {
  @on(T.OnBeforeCalculateDamage)
  static reduce(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const ward = ctx.read(targets.sourceMark.first())
    if (!ward || !conditions.selfBeDamaged(ctx) || ctx.parent.origin.trigger === 'effect') return
    const category = ward.duration > 2 ? 'Physical' : 'Special'
    if (ctx.parent.damageType === category) ops.modifyDamage({ percent: -50, delta: 0 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'heal-next-entrant-quarter', sourceKind: 'petMark' })
export class HealNextEntrant {
  @on(T.OnOwnerSwitchIn)
  static heal(ctx: Frame<T.OnOwnerSwitchIn>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet) ops.heal(Math.floor(pet.stat.maxHp / 4))(ctx, [pet])
    targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'copy-statuses-on-successful-action', sourceKind: 'petMark' })
export class CopyStatuses {
  @on(T.AfterUseSkillCheck)
  static copy(ctx: Frame<T.AfterUseSkillCheck>) {
    if (!conditions.ownerUsesSkill(ctx)) return
    const opponent = ctx.read(targets.opponentActive.first())
    if (!opponent) return
    for (const mark of ctx.parent.pet.marks) {
      if (mark.isActive && !mark.isSuppressed && mark.tags.includes('exceptional'))
        ops.addMark(mark.base, { stack: mark.stack, duration: mark.duration })(ctx, [opponent])
    }
  }
}

@effect({ id: 'grant-fusulingyu-on-entry', sourceKind: 'petMark' })
export class GrantRecoveryField {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-fusulingyu-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        const field = prototype(content, 'mark_fusulingyu')
        if (pet && conditions.ownerIsActive(ctx) && !pet.marks.some(m => m.isActive && m.baseId === field.id))
          ops.addMark(field)(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'heal-9-percent-below-half-at-turn-end', sourceKind: 'petMark' })
export class FieldRecovery {
  @on(T.TurnEnd)
  static heal(ctx: Frame<T.TurnEnd>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.ownerIsActive(ctx) && pet.currentHp * 2 < pet.stat.maxHp)
      ops.heal(Math.floor((pet.stat.maxHp * 9) / 100))(ctx, [pet])
  }
}

@effect({ id: 'heal-13-percent-when-damaged-below-13-percent', sourceKind: 'petMark' })
export class LowHealthRecovery {
  @on(T.OnDamage)
  static heal(ctx: Frame<T.OnDamage>) {
    const pet = ctx.parent.target
    if (conditions.selfBeDamaged(ctx) && pet.currentHp > 0 && pet.currentHp * 100 < 13 * pet.stat.maxHp)
      ops.heal(Math.floor((pet.stat.maxHp * 13) / 100))(ctx, [pet])
  }
}

@effect({ id: 'add-65-fixed-damage', sourceKind: 'skill' })
export class AddFixedDamage {
  @on(T.OnBeforeCalculateDamage)
  static damage(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: 0, delta: 65 })(ctx, [ctx.parent])
  }
}

const drained = defineEffectState({ id: 'northern-spirit-beasts-community:drained-hp', type: 'number', default: 0 })

function drain(content: EffectModuleContext, behavior: string, amount: (ctx: Frame<T.BeforeHit>) => number) {
  return defineCodeEffect({
    id: content.id(behavior),
    sourceKind: 'skill',
    triggers: [T.BeforeHit, T.OnBeforeCalculateDamage, T.OnHit],
    apply(ctx) {
      if (!conditions.selfUsesSkill(ctx)) return
      if (ctx.trigger === T.BeforeHit) ctx.ops.setEffectState(drained, amount(ctx))
      else if (ctx.trigger === T.OnBeforeCalculateDamage) {
        if (ctx.parent.origin.trigger !== 'effect')
          ops.modifyDamage({ percent: 0, delta: ctx.getEffectState(drained) })(ctx, [ctx.parent])
      } else if (ctx.trigger === T.OnHit && ctx.getEffectState(drained) > 0) {
        ops.heal(ctx.getEffectState(drained))(ctx, [ctx.parent.pet])
      }
    },
  })
}

@effect({ id: 'drain-13-percent-target-hp-up-to-100', sourceKind: 'skill' })
export class DrainCurrentHealth {
  static create(content: EffectModuleContext) {
    return drain(content, 'drain-13-percent-target-hp-up-to-100', ctx =>
      Math.min(100, Math.floor(((ctx.parent.actualTarget?.currentHp ?? 0) * 13) / 100)),
    )
  }
}

@effect({ id: 'drain-65-below-half-health', sourceKind: 'skill' })
export class DrainWhileInjured {
  static create(content: EffectModuleContext) {
    return drain(content, 'drain-65-below-half-health', ctx =>
      ctx.parent.pet.currentHp * 2 < ctx.parent.pet.stat.maxHp ? 65 : 0,
    )
  }
}

@effect({ id: 'pay-65-hp-gain-15-rage-above-half', sourceKind: 'skill' })
export class ExchangeHealthForRage {
  @on(T.OnHit)
  static exchange(ctx: Frame<T.OnHit>) {
    const pet = ctx.parent.pet
    if (conditions.selfUsesSkill(ctx) && pet.currentHp * 2 > pet.stat.maxHp) {
      ops.dealDamage(65)(ctx, [pet])
      ops.addRage(15)(ctx, [ctx.parent.origin])
    }
  }
}

@effect({ id: 'heal-half-current-health', sourceKind: 'skill' })
export class HealHalfCurrentHealth {
  @on(T.OnHit)
  static heal(ctx: Frame<T.OnHit>) {
    const pet = ctx.parent.pet
    if (conditions.selfUsesSkill(ctx)) ops.heal(Math.floor(pet.currentHp / 2))(ctx, [pet])
  }
}

@effect({ id: 'heal-both-half-max-health', sourceKind: 'skill' })
export class HealBoth {
  @on(T.OnHit)
  static heal(ctx: Frame<T.OnHit>) {
    if (!conditions.selfUsesSkill(ctx)) return
    for (const pet of [ctx.parent.pet, ctx.read(targets.opponentActive.first())]) {
      if (pet) ops.heal(Math.floor(pet.stat.maxHp / 2))(ctx, [pet])
    }
  }
}
