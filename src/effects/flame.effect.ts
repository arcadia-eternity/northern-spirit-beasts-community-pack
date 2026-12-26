import {
  conditions,
  defineEffectState,
  effect,
  ops,
  targets,
  EffectTrigger as T,
  type BaseMark,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
  type baseMarkId,
  defineCodeEffect,
  contexts,
  numberParam,
} from '@arcadia-eternity/content-sdk'
import { rageCap } from './rage'

function localMark(content: EffectModuleContext, id: string): BaseMark {
  const mark = content.marks.get(content.id(id) as baseMarkId)
  if (!mark) throw new Error('Missing mark ' + id)
  return mark
}

function storedRage(pet: Pet, content: EffectModuleContext) {
  return pet.marks.find(m => m.isActive && !m.isSuppressed && m.baseId === content.id('mark_chucunnuqi'))
}

const passingRage = defineEffectState({
  id: 'northern-spirit-beasts-community:passing-rage',
  type: 'number',
  default: 0,
})

@effect({ id: 'effect_ability_double_rage_store_overflow_and_transfer_half', sourceKind: 'petMark' })
export class RageReserve {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_ability_double_rage_store_overflow_and_transfer_half'),
      sourceKind: 'petMark',
      triggers: [T.BeforeRageGain, T.OnRageGain, T.OnRageLoss, T.OnOwnerSwitchOut],
      operations: [
        'modifyRage',
        { operation: 'addMark', target: 'self' },
        { operation: 'addRage', target: 'self' },
        { operation: 'consumeStacks', target: 'self' },
        { operation: 'setRage', target: 'self' },
        { operation: 'removeMark', target: 'self' },
      ],
      markRelations: [
        { operation: 'check', target: 'self', markId: content.id('mark_chucunnuqi') },
        { operation: 'add', target: 'self', markId: content.id('mark_chucunnuqi') },
        { operation: 'consume', target: 'self', markId: content.id('mark_chucunnuqi') },
        { operation: 'remove', target: 'self', markId: content.id('mark_chucunnuqi') },
      ],
      apply(ctx) {
        if (ctx.trigger === T.BeforeRageGain) return RageReserve.double(ctx)
        if (ctx.trigger === T.OnRageGain) return RageReserve.store(ctx, content)
        if (ctx.trigger === T.OnRageLoss) return RageReserve.restore(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchOut) return RageReserve.pass(ctx, content)
      },
    })
  }

  static double(ctx: Frame<T.BeforeRageGain>) {
    if (conditions.ownerIsActive(ctx) && conditions.ownerReceivesRage(ctx))
      ops.modifyRage({ percent: 100, delta: 0 })(ctx, [ctx.parent])
  }

  static store(ctx: Frame<T.OnRageGain>, content: EffectModuleContext) {
    if (!conditions.ownerIsActive(ctx) || !conditions.ownerReceivesRage(ctx)) return
    const event = ctx.parent
    const pet = ctx.read(targets.ownerPet.first())
    if (!pet || pet.currentRage < rageCap(pet)) return
    const [percent, delta] = event.modified
    const requested = Math.floor((event.value * (100 + percent)) / 100 + delta)
    // SDK 6 exposes the applied change and numeric modifiers. The base gain limiter
    // reads its cap from the owning mark's stack, including when the gauge is full.
    const cap = pet.marks.reduce(
      (smallest, mark) =>
        mark.isActive && !mark.isSuppressed && mark.effects.some(effect => effect.id === 'effect_mark_limit_rage_gain')
          ? Math.min(smallest, mark.stack)
          : smallest,
      Infinity,
    )
    const overflow = Math.min(requested, cap) - event.rageChangeResult
    if (overflow > 0)
      ops.addMark(localMark(content, 'mark_chucunnuqi'), { stack: Math.min(100, overflow) })(ctx, [pet])
  }

  static restore(ctx: Frame<T.OnRageLoss>, content: EffectModuleContext) {
    const event = ctx.parent
    if (event.reason === 'switch' && event.parent.type === 'switch-pet') {
      const owner = ctx.read(targets.ownerPet.first())
      if (owner && 'switchOutPet' in event.parent && event.parent.switchOutPet === owner) {
        const amount = ctx.getEffectState(passingRage)
        ctx.ops.setEffectState(passingRage, 0)
        if (amount > 0) ops.addRage(amount)(ctx, [event.parent.switchInPet])
      }
      return
    }
    if (!conditions.ownerIsActive(ctx) || !conditions.ownerReceivesRage(ctx)) return
    const pet = ctx.read(targets.ownerPet.first())
    if (!pet) return
    const reserve = storedRage(pet, content)
    if (!reserve) return
    const amount = Math.min(rageCap(pet) - pet.currentRage, reserve.stack)
    if (amount > 0) {
      ops.consumeStacks(amount)(ctx, [reserve])
      // Moving existing points back to the main gauge must not generate another doubled gain.
      ops.setRage(pet.currentRage + amount)(ctx, [pet])
    }
  }

  static pass(ctx: Frame<T.OnOwnerSwitchOut>, content: EffectModuleContext) {
    const outgoing = ctx.parent.switchOutPet
    const reserve = outgoing && storedRage(outgoing, content)
    if (!outgoing?.isAlive || !reserve) return
    ctx.ops.setEffectState(passingRage, Math.floor(reserve.stack / 2))
    ops.removeMark()(ctx, [reserve])
  }
}

@effect({ id: 'effect_skill_add_power_50_if_rage_above_50', sourceKind: 'skill' })
export class RagePower {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_power_50_if_rage_above_50'),
      sourceKind: 'skill',
      triggers: [T.BeforeUseSkillCheck],
      when: ctx => conditions.selfUsesSkill(ctx) && ctx.parent.pet.currentRage > 50,
      apply: contexts.skillUse.apply(ops.addPower(50)),
    })
  }
}

const storedAtCast = defineEffectState({
  id: 'northern-spirit-beasts-community:stored-rage-on-cast',
  type: 'number',
  default: 0,
})

@effect({ id: 'effect_skill_add_damage_equal_to_stored_rage_before_payment', sourceKind: 'skill' })
export class StoredRageDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_damage_equal_to_stored_rage_before_payment'),
      sourceKind: 'skill',
      triggers: [T.BeforeUseSkillCheck, T.OnBeforeCalculateDamage],
      markRelations: [{ operation: 'check', target: 'self', markId: content.id('mark_chucunnuqi') }],
      operations: ['modifyDamage'],
      apply(ctx) {
        if (ctx.trigger === T.BeforeUseSkillCheck) return StoredRageDamage.capture(ctx, content)
        if (ctx.trigger === T.OnBeforeCalculateDamage) return StoredRageDamage.add(ctx)
      },
    })
  }

  static capture(ctx: Frame<T.BeforeUseSkillCheck>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx))
      ctx.ops.setEffectState(storedAtCast, storedRage(ctx.parent.pet, content)?.stack ?? 0)
  }

  static add(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: 0, delta: ctx.getEffectState(storedAtCast) })(ctx, [ctx.parent])
  }
}

@effect({ id: 'effect_emblem_add_liehuolingyu_on_entry', sourceKind: 'petMark' })
export class FlameDomain {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_emblem_add_liehuolingyu_on_entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_liehuolingyu') }],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return FlameDomain.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return FlameDomain.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_liehuolingyu')))(ctx)
  }
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_liehuolingyu')))(ctx)
  }
}

@effect({ id: 'effect_mark_add_rage_10_at_turn_end_below_half_hp', sourceKind: 'petMark' })
export class LowHpRage {
  static create(content: EffectModuleContext) {
    const rageGain = numberParam({ default: 10, role: 'rageGain' })
    return defineCodeEffect({
      id: content.id('effect_mark_add_rage_10_at_turn_end_below_half_hp'),
      sourceKind: 'petMark',
      triggers: [T.TurnEnd],
      parameters: { rageGain },
      operations: [{ operation: 'addRage', target: 'self', parameters: { rageGain } }],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (pet && conditions.ownerIsActive(ctx) && pet.currentHp * 2 < pet.stat.maxHp)
          ops.addRage(rageGain)(ctx, [pet])
      },
    })
  }
}

function grantOnHit(ctx: Frame<T.OnHit>, content: EffectModuleContext, mark: string, stack = 1) {
  if (conditions.selfUsesSkill(ctx)) ops.addMark(localMark(content, mark), { stack })(ctx, [ctx.parent.pet])
}

@effect({ id: 'effect_skill_add_mark_self_jihuo', sourceKind: 'skill' })
export class GiveRapidFire {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_mark_self_jihuo'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_jihuo'), { stack: 1 })),
    })
  }
}

@effect({ id: 'effect_skill_add_self_shield_150_and_defenses_70', sourceKind: 'skill' })
export class GiveShieldAndDefenses {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_self_shield_150_and_defenses_70'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [
        { operation: 'add', target: 'self', markId: content.id('mark_bumielieyan') },
        { operation: 'add', target: 'self', markId: content.id('mark_liehuo') },
      ],
      apply(ctx) {
        grantOnHit(ctx, content, 'mark_bumielieyan', 150)
        grantOnHit(ctx, content, 'mark_liehuo')
      },
    })
  }
}

@effect({ id: 'effect_mark_raise_def_spd_70', sourceKind: 'petMark' })
export class IncreaseDefenses {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_raise_def_spd_70'),
      sourceKind: 'petMark',
      triggers: [T.OnMarkCreated],
      operations: [{ operation: 'addAttributeModifier', target: 'self' }],
      apply(ctx) {
        targets.ownerPet.apply(ops.addAttributeModifier('def', 'delta', 70))(ctx)
        targets.ownerPet.apply(ops.addAttributeModifier('spd', 'delta', 70))(ctx)
      },
    })
  }
}

@effect({ id: 'effect_mark_add_rage_35_on_shield_removal', sourceKind: 'petMark' })
export class ShieldRage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_add_rage_35_on_shield_removal'),
      sourceKind: 'petMark',
      triggers: [T.OnMarkDestroy],
      apply: targets.ownerPet.apply(ops.addRage(35)),
    })
  }
}

@effect({ id: 'effect_skill_add_mark_self_tisu_35', sourceKind: 'skill' })
export class GrantSpeed {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_mark_self_tisu_35'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_tisu'), { stack: 1 })),
    })
  }
}

@effect({ id: 'effect_mark_raise_spe_35', sourceKind: 'petMark' })
export class IncreaseSpeed {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_raise_spe_35'),
      sourceKind: 'petMark',
      triggers: [T.OnMarkCreated],
      apply: targets.ownerPet.apply(ops.addAttributeModifier('spe', 'delta', 35)),
    })
  }
}

@effect({ id: 'effect_skill_add_mark_self_menghuo', sourceKind: 'skill' })
export class GrantBlaze {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_mark_self_menghuo'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_menghuo'), { stack: 1 })),
    })
  }
}

@effect({ id: 'effect_mark_raise_atk_spa_35', sourceKind: 'petMark' })
export class IncreaseOffenses {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_raise_atk_spa_35'),
      sourceKind: 'petMark',
      triggers: [T.OnMarkCreated],
      operations: [{ operation: 'addAttributeModifier', target: 'self' }],
      apply(ctx) {
        targets.ownerPet.apply(ops.addAttributeModifier('atk', 'delta', 35))(ctx)
        targets.ownerPet.apply(ops.addAttributeModifier('spa', 'delta', 35))(ctx)
      },
    })
  }
}
