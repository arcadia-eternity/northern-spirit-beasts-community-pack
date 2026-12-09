import {
  conditions,
  defineEffectState,
  effect,
  on,
  ops,
  targets,
  EffectTrigger as T,
  type BaseMark,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
  type baseMarkId,
} from '@arcadia-eternity/content-sdk'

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
  @on(T.BeforeRageGain)
  static double(ctx: Frame<T.BeforeRageGain>) {
    if (conditions.ownerIsActive(ctx) && conditions.ownerReceivesRage(ctx))
      ops.modifyRage({ percent: 100, delta: 0 })(ctx, [ctx.parent])
  }

  @on(T.OnRageGain)
  static store(ctx: Frame<T.OnRageGain>, content: EffectModuleContext) {
    if (!conditions.ownerIsActive(ctx) || !conditions.ownerReceivesRage(ctx)) return
    const event = ctx.parent
    if (event.target.currentRage < event.target.maxRage) return
    const [percent, delta] = event.modified
    const requested = Math.floor((event.value * (100 + percent)) / 100 + delta)
    // SDK 6 exposes the applied change and numeric modifiers. The base gain limiter
    // reads its cap from the owning mark's stack, including when the gauge is full.
    const cap = event.target.activePet.marks.reduce(
      (smallest, mark) =>
        mark.isActive && !mark.isSuppressed && mark.effects.some(effect => effect.id === 'effect_mark_limit_rage_gain')
          ? Math.min(smallest, mark.stack)
          : smallest,
      Infinity,
    )
    const overflow = Math.min(requested, cap) - event.rageChangeResult
    if (overflow > 0)
      ops.addMark(localMark(content, 'mark_chucunnuqi'), { stack: Math.min(100, overflow) })(ctx, [
        event.target.activePet,
      ])
  }

  @on(T.OnRageLoss)
  static restore(ctx: Frame<T.OnRageLoss>, content: EffectModuleContext) {
    const event = ctx.parent
    if (event.reason === 'switch' && event.parent.type === 'switch-pet') {
      const owner = ctx.read(targets.ownerPet.first())
      if (owner && 'switchOutPet' in event.parent && event.parent.switchOutPet === owner) {
        const amount = ctx.getEffectState(passingRage)
        ctx.ops.setEffectState(passingRage, 0)
        if (amount > 0) ops.addRage(amount)(ctx, [event.target])
      }
      return
    }
    if (!conditions.ownerIsActive(ctx) || !conditions.ownerReceivesRage(ctx)) return
    const reserve = storedRage(event.target.activePet, content)
    if (!reserve) return
    const amount = Math.min(event.target.maxRage - event.target.currentRage, reserve.stack)
    if (amount > 0) {
      ops.consumeStacks(amount)(ctx, [reserve])
      // Moving existing points back to the main gauge must not generate another doubled gain.
      ops.setRage(event.target.currentRage + amount)(ctx, [event.target])
    }
  }

  @on(T.OnOwnerSwitchOut)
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
  @on(T.BeforeUseSkillCheck)
  static power(ctx: Frame<T.BeforeUseSkillCheck>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.currentRage > 50) ops.addPower(50)(ctx, [ctx.parent])
  }
}

const storedAtCast = defineEffectState({
  id: 'northern-spirit-beasts-community:stored-rage-on-cast',
  type: 'number',
  default: 0,
})

@effect({ id: 'effect_skill_add_damage_equal_to_stored_rage_before_payment', sourceKind: 'skill' })
export class StoredRageDamage {
  @on(T.BeforeUseSkillCheck)
  static capture(ctx: Frame<T.BeforeUseSkillCheck>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx))
      ctx.ops.setEffectState(storedAtCast, storedRage(ctx.parent.pet, content)?.stack ?? 0)
  }

  @on(T.OnBeforeCalculateDamage)
  static add(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: 0, delta: ctx.getEffectState(storedAtCast) })(ctx, [ctx.parent])
  }
}

@effect({ id: 'effect_emblem_add_liehuolingyu_on_entry', sourceKind: 'petMark' })
export class FlameDomain {
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_liehuolingyu')))(ctx)
  }
  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_liehuolingyu')))(ctx)
  }
}

@effect({ id: 'effect_mark_add_rage_10_at_turn_end_below_half_hp', sourceKind: 'petMark' })
export class LowHpRage {
  @on(T.TurnEnd)
  static recover(ctx: Frame<T.TurnEnd>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.ownerIsActive(ctx) && pet.currentHp * 2 < pet.stat.maxHp) ops.addRage(10)(ctx, [pet])
  }
}

function grantOnHit(ctx: Frame<T.OnHit>, content: EffectModuleContext, mark: string, stack = 1) {
  if (conditions.selfUsesSkill(ctx)) ops.addMark(localMark(content, mark), { stack })(ctx, [ctx.parent.pet])
}

@effect({ id: 'effect_skill_add_mark_self_jihuo', sourceKind: 'skill' })
export class GiveRapidFire {
  @on(T.OnHit)
  static grant(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_jihuo')
  }
}

@effect({ id: 'effect_skill_add_self_shield_150_and_defenses_70', sourceKind: 'skill' })
export class GiveShieldAndDefenses {
  @on(T.OnHit)
  static grant(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_bumielieyan', 150)
    grantOnHit(ctx, content, 'mark_liehuo')
  }
}

@effect({ id: 'effect_mark_raise_def_spd_70', sourceKind: 'petMark' })
export class IncreaseDefenses {
  @on(T.OnMarkCreated)
  static apply(ctx: Frame<T.OnMarkCreated>) {
    targets.ownerPet.apply(ops.addAttributeModifier('def', 'delta', 70))(ctx)
    targets.ownerPet.apply(ops.addAttributeModifier('spd', 'delta', 70))(ctx)
  }
}

@effect({ id: 'effect_mark_add_rage_35_on_shield_removal', sourceKind: 'petMark' })
export class ShieldRage {
  @on(T.OnMarkDestroy)
  static recover(ctx: Frame<T.OnMarkDestroy>) {
    targets.ownerPet.apply(ops.addRage(35))(ctx)
  }
}

@effect({ id: 'effect_skill_add_mark_self_tisu_35', sourceKind: 'skill' })
export class GrantSpeed {
  @on(T.OnHit)
  static grant(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_tisu')
  }
}

@effect({ id: 'effect_mark_raise_spe_35', sourceKind: 'petMark' })
export class IncreaseSpeed {
  @on(T.OnMarkCreated)
  static apply(ctx: Frame<T.OnMarkCreated>) {
    targets.ownerPet.apply(ops.addAttributeModifier('spe', 'delta', 35))(ctx)
  }
}

@effect({ id: 'effect_skill_add_mark_self_menghuo', sourceKind: 'skill' })
export class GrantBlaze {
  @on(T.OnHit)
  static grant(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_menghuo')
  }
}

@effect({ id: 'effect_mark_raise_atk_spa_35', sourceKind: 'petMark' })
export class IncreaseOffenses {
  @on(T.OnMarkCreated)
  static apply(ctx: Frame<T.OnMarkCreated>) {
    targets.ownerPet.apply(ops.addAttributeModifier('atk', 'delta', 35))(ctx)
    targets.ownerPet.apply(ops.addAttributeModifier('spa', 'delta', 35))(ctx)
  }
}
