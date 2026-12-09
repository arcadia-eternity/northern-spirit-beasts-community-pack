import {
  conditions, effect, on, ops, targets, EffectTrigger as T,
  type EffectModuleContext, type NativeEffectContext as Frame, type Pet, type baseMarkId,
} from '@arcadia-eternity/content-sdk'

function mark(content: EffectModuleContext, id: string, base = false) {
  const key = (base ? id : content.id(id)) as baseMarkId
  const definition = content.marks.get(key)
  if (!definition) throw new Error('Missing mark ' + key)
  return definition
}

function stages(pet: Pet | undefined, direction: 'up' | 'down') {
  return pet?.marks.reduce((sum, m) =>
    m.isActive && !m.isSuppressed && m.baseId.startsWith('stat_stage_') && m.baseId.endsWith('_' + direction)
      ? sum + m.stack : sum, 0) ?? 0
}

@effect({ id: 'effect_skill_add_fazhou_to_target', sourceKind: 'skill' })
export class ApplyDefenseCurse {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.actualTarget)
      ops.addMark(mark(content, 'mark_fazhou'))(ctx, [ctx.parent.actualTarget])
  }
}

@effect({ id: 'effect_mark_lower_def_spd_1_stage_next_turn_start', sourceKind: 'petMark' })
export class LowerBothDefensesNextTurn {
  @on(T.TurnStart)
  static weaken(ctx: Frame<T.TurnStart>) {
    if (!conditions.markInCountingRound(ctx)) return
    targets.ownerPet.apply(ops.changeStatStage('def', -1))(ctx)
    targets.ownerPet.apply(ops.changeStatStage('spd', -1))(ctx)
    targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'effect_skill_gain_30_rage_if_target_has_stat_drop', sourceKind: 'skill' })
export class GainRageAgainstWeakened {
  @on(T.OnHit)
  static gain(ctx: Frame<T.OnHit>) {
    if (conditions.selfUsesSkill(ctx) && stages(ctx.parent.actualTarget, 'down') > 0)
      ops.addRage(30)(ctx, [ctx.parent.origin])
  }
}

@effect({ id: 'effect_skill_add_20_crit_rate_per_target_boost_stage', sourceKind: 'skill' })
export class CritPerTargetBoost {
  @on(T.AfterUseSkillCheck)
  static boost(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.selfUsesSkill(ctx)) ops.addCritRate(20 * stages(ctx.parent.actualTarget, 'up'))(ctx, [ctx.parent])
  }
}

@effect({ id: 'effect_skill_add_shazhou_to_target', sourceKind: 'skill' })
export class ApplyCriticalCurse {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.actualTarget)
      ops.addMark(mark(content, 'mark_shazhou'))(ctx, [ctx.parent.actualTarget])
  }
}

@effect({ id: 'effect_mark_increase_incoming_crit_damage_35_percent', sourceKind: 'petMark' })
export class IncreaseIncomingCriticalDamage {
  @on(T.OnBeforeCalculateDamage)
  static amplify(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.crit)
      ops.modifyDamage({ percent: 35, delta: 0 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'effect_skill_petrify_10_percent_or_60_on_crit', sourceKind: 'skill' })
export class PetrifyOnHit {
  @on(T.OnHit)
  static petrify(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.actualTarget && conditions.chance(ctx.parent.crit ? 60 : 10)(ctx))
      ops.addMark(mark(content, 'mark_shihua', true))(ctx, [ctx.parent.actualTarget])
  }
}

@effect({ id: 'effect_skill_gain_shabaotunshi_per_cleared_negative_stage', sourceKind: 'skill' })
export class ConvertWeaknessToDamage {
  @on(T.OnHit)
  static cleanse(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (!conditions.selfUsesSkill(ctx)) return
    const pet = ctx.parent.pet
    const before = stages(pet, 'down')
    ops.clearStatStages({ stats: [], strategy: 'negative' })(ctx, [pet])
    const cleared = before - stages(pet, 'down')
    if (cleared > 0) ops.addMark(mark(content, 'mark_shabaotunshi'), { stack: cleared })(ctx, [pet])
  }
}

@effect({ id: 'effect_mark_raise_next_attack_damage_10_percent_per_stack', sourceKind: 'petMark' })
export class IncreaseNextAttackPerStack {
  @on(T.OnBeforeCalculateDamage)
  static amplify(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const source = ctx.read(targets.sourceMark.first())
    if (source && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: source.stack * 10, delta: 0 })(ctx, [ctx.parent])
  }

  @on(T.AfterSkillHits)
  static consume(ctx: Frame<T.AfterSkillHits>) {
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status' && ctx.parent.hitResult)
      targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'effect_skill_add_songzang_to_self', sourceKind: 'skill' })
export class GrantNextRoundDamage {
  @on(T.OnHit)
  static grant(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx)) ops.addMark(mark(content, 'mark_songzang'))(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'effect_mark_raise_damage_60_percent_in_counting_round', sourceKind: 'petMark' })
export class IncreaseDamageNextRound {
  @on(T.OnBeforeCalculateDamage)
  static amplify(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect' && conditions.markInCountingRound(ctx))
      ops.modifyDamage({ percent: 60, delta: 0 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'effect_skill_gain_shapo_on_defeat', sourceKind: 'skill' })
export class CaptureDefeatedSoul {
  @on(T.OnDefeat)
  static capture(ctx: Frame<T.OnDefeat>, content: EffectModuleContext) {
    const skill = ctx.read(targets.sourceSkill.first())
    if (skill && ctx.parent.skill === skill && ctx.parent.killer && ctx.parent.target !== ctx.parent.killer)
      ops.addMark(mark(content, 'mark_shapo'))(ctx, [ctx.parent.killer])
  }
}

@effect({ id: 'effect_mark_sure_hit_and_attack_crit_next_skill', sourceKind: 'petMark' })
export class NextSkillSureHitAndCritical {
  @on(T.AfterUseSkillCheck)
  static grant(ctx: Frame<T.AfterUseSkillCheck>) {
    if (!conditions.ownerUsesSkill(ctx)) return
    ops.setSureHit()(ctx, [ctx.parent])
    if (ctx.parent.category !== 'Status') ops.setSureCrit()(ctx, [ctx.parent])
    targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'effect_skill_reduce_hp_to_one_add_lost_hp_power_max_514', sourceKind: 'skill' })
export class PayLifeForPower {
  @on(T.BeforeHit)
  static pay(ctx: Frame<T.BeforeHit>) {
    if (!conditions.selfUsesSkill(ctx)) return
    const lost = ctx.parent.pet.currentHp - 1
    targets.ownerPet.property('currentHp').apply(ops.assign(1))(ctx)
    ops.addPower(Math.min(514, lost))(ctx, [ctx.parent])
  }
}

@effect({ id: 'effect_ability_raise_atk_spa_1_stage_on_critical_damage_taken', sourceKind: 'petMark' })
export class BoostAfterReceivingCriticalHit {
  @on(T.OnDamage)
  static boost(ctx: Frame<T.OnDamage>) {
    if (!conditions.selfBeDamaged(ctx) || ctx.parent.origin.trigger === 'effect' || !ctx.parent.crit) return
    targets.ownerPet.apply(ops.changeStatStage('atk', 1))(ctx)
    targets.ownerPet.apply(ops.changeStatStage('spa', 1))(ctx)
  }
}

@effect({ id: 'effect_emblem_gain_shamolingyu_on_entry', sourceKind: 'petMark' })
export class GrantDesertField {
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    GrantDesertField.grant(ctx, content)
  }

  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    GrantDesertField.grant(ctx, content)
  }

  static grant(ctx: Frame<T.OnBattleStart | T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    if (!conditions.ownerIsActive(ctx)) return
    const pet = ctx.read(targets.ownerPet.first())
    const field = mark(content, 'mark_shamolingyu')
    if (pet && !pet.marks.some(m => m.isActive && m.baseId === field.id))
      ops.addMark(field)(ctx, [pet])
  }
}

@effect({ id: 'effect_mark_raise_damage_15_percent_below_half_hp', sourceKind: 'petMark' })
export class IncreaseLowHpDamage {
  @on(T.OnBeforeCalculateDamage)
  static amplify(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect' && pet.currentHp * 2 < pet.stat.maxHp)
      ops.modifyDamage({ percent: 15, delta: 0 })(ctx, [ctx.parent])
  }
}
