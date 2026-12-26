import { boosts, drops } from './stat-stages'
import {
  defineCodeEffect,
  numberParam,
  conditions,
  effect,
  ops,
  targets,
  EffectTrigger as T,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
  type baseMarkId,
  contexts,
} from '@arcadia-eternity/content-sdk'

function mark(content: EffectModuleContext, id: string, base = false) {
  const key = (base ? id : content.id(id)) as baseMarkId
  const definition = content.marks.get(key)
  if (!definition) throw new Error('Missing mark ' + key)
  return definition
}

function stages(pet: Pet | undefined, direction: 'up' | 'down') {
  return (
    pet?.marks.reduce(
      (sum, m) =>
        m.isActive && !m.isSuppressed && m.baseId.startsWith('stat_stage_') && m.baseId.endsWith('_' + direction)
          ? sum + m.stack
          : sum,
      0,
    ) ?? 0
  )
}

@effect({ id: 'effect_skill_add_fazhou_to_target', sourceKind: 'skill' })
export class ApplyDefenseCurse {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_fazhou_to_target'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, 'mark_fazhou'))),
    })
  }
}

@effect({ id: 'effect_mark_lower_def_spd_1_stage_next_turn_start', sourceKind: 'petMark' })
export class LowerBothDefensesNextTurn {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_lower_def_spd_1_stage_next_turn_start'),
      sourceKind: 'petMark',
      triggers: [T.TurnStart],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'def', direction: 'down' },
        { operation: 'changeStatStage', target: 'self', stat: 'spd', direction: 'down' },
        { operation: 'removeMark', target: 'self' },
      ],
      apply(ctx) {
        if (!conditions.markInCountingRound(ctx)) return
        targets.ownerPet.apply(ops.changeStatStage('def', -1))(ctx)
        targets.ownerPet.apply(ops.changeStatStage('spd', -1))(ctx)
        targets.sourceMark.apply(ops.removeMark())(ctx)
      },
    })
  }
}

@effect({ id: 'effect_skill_gain_30_rage_if_target_has_stat_drop', sourceKind: 'skill' })
export class GainRageAgainstWeakened {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_gain_30_rage_if_target_has_stat_drop'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: drops }],
      when: ctx => Boolean(conditions.selfUsesSkill(ctx) && stages(ctx.parent.actualTarget, 'down') > 0),
      apply: targets.ownerPet.apply(ops.addRage(30)),
    })
  }
}

@effect({ id: 'effect_skill_add_20_crit_rate_per_target_boost_stage', sourceKind: 'skill' })
export class CritPerTargetBoost {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_20_crit_rate_per_target_boost_stage'),
      sourceKind: 'skill',
      triggers: [T.AfterUseSkillCheck],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: boosts }],
      operations: ['addCritRate'],
      apply(ctx) {
        if (conditions.selfUsesSkill(ctx))
          ops.addCritRate(20 * stages(ctx.parent.actualTarget, 'up'))(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'effect_skill_add_shazhou_to_target', sourceKind: 'skill' })
export class ApplyCriticalCurse {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_shazhou_to_target'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, 'mark_shazhou'))),
    })
  }
}

@effect({ id: 'effect_mark_increase_incoming_crit_damage_35_percent', sourceKind: 'petMark' })
export class IncreaseIncomingCriticalDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_increase_incoming_crit_damage_35_percent'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx => conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.crit,
      apply: contexts.damage.apply(ops.modifyDamage({ percent: 35, delta: 0 })),
    })
  }
}

@effect({ id: 'effect_skill_petrify_10_percent_or_60_on_crit', sourceKind: 'skill' })
export class PetrifyOnHit {
  static create(content: EffectModuleContext) {
    const base = numberParam({ default: 10, markId: 'mark_shihua', tags: ['skill_effect_probability'] })
    const critical = numberParam({ default: 60, markId: 'mark_shihua', tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('effect_skill_petrify_10_percent_or_60_on_crit'),
      sourceKind: 'skill',
      parameters: { base, critical },
      triggers: [T.OnHit],
      operations: [
        { operation: 'addMark', target: 'skillTarget', parameters: { triggerChance: base } },
        { operation: 'addMark', target: 'skillTarget', parameters: { triggerChance: critical } },
      ],
      markRelations: [{ operation: 'add', target: 'skillTarget', markId: 'mark_shihua' }],
      apply(ctx) {
        if (
          conditions.selfUsesSkill(ctx) &&
          ctx.parent.actualTarget &&
          conditions.chance(ctx.parent.crit ? critical : base)(ctx)
        )
          ops.addMark(mark(content, 'mark_shihua', true))(ctx, [ctx.parent.actualTarget])
      },
    })
  }
}

@effect({ id: 'effect_skill_gain_shabaotunshi_per_cleared_negative_stage', sourceKind: 'skill' })
export class ConvertWeaknessToDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_gain_shabaotunshi_per_cleared_negative_stage'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [
        { operation: 'clearStatStages', target: 'self' },
        { operation: 'addMark', target: 'self' },
      ],
      markRelations: [
        { operation: 'check', target: 'self', markId: drops },
        { operation: 'add', target: 'self', markId: content.id('mark_shabaotunshi') },
      ],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx)) return
        const pet = ctx.parent.pet
        const before = stages(pet, 'down')
        ops.clearStatStages({ stats: [], strategy: 'negative' })(ctx, [pet])
        const cleared = before - stages(pet, 'down')
        if (cleared > 0) ops.addMark(mark(content, 'mark_shabaotunshi'), { stack: cleared })(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'effect_mark_raise_next_attack_damage_10_percent_per_stack', sourceKind: 'petMark' })
export class IncreaseNextAttackPerStack {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_raise_next_attack_damage_10_percent_per_stack'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage, T.AfterSkillHits],
      operations: ['modifyDamage', { operation: 'removeMark', target: 'self' }],
      apply(ctx) {
        if (ctx.trigger === T.OnBeforeCalculateDamage) return IncreaseNextAttackPerStack.amplify(ctx)
        if (ctx.trigger === T.AfterSkillHits) return IncreaseNextAttackPerStack.consume(ctx)
      },
    })
  }

  static amplify(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const source = ctx.read(targets.sourceMark.first())
    if (source && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: source.stack * 10, delta: 0 })(ctx, [ctx.parent])
  }

  static consume(ctx: Frame<T.AfterSkillHits>) {
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status' && ctx.parent.hitResult)
      targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

@effect({ id: 'effect_skill_add_songzang_to_self', sourceKind: 'skill' })
export class GrantNextRoundDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_add_songzang_to_self'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(mark(content, 'mark_songzang'))),
    })
  }
}

@effect({ id: 'effect_mark_raise_damage_60_percent_in_counting_round', sourceKind: 'petMark' })
export class IncreaseDamageNextRound {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_raise_damage_60_percent_in_counting_round'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx =>
        Boolean(
          conditions.selfUsesSkill(ctx) &&
          ctx.parent.origin.trigger !== 'effect' &&
          conditions.markInCountingRound(ctx),
        ),
      apply: contexts.damage.apply(ops.modifyDamage({ percent: 60, delta: 0 })),
    })
  }
}

@effect({ id: 'effect_skill_gain_shapo_on_defeat', sourceKind: 'skill' })
export class CaptureDefeatedSoul {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_gain_shapo_on_defeat'),
      sourceKind: 'skill',
      triggers: [T.OnDefeat],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_shapo') }],
      apply(ctx) {
        const skill = ctx.read(targets.sourceSkill.first())
        if (skill && ctx.parent.skill === skill && ctx.parent.killer && ctx.parent.target.owner !== ctx.parent.killer.owner)
          ops.addMark(mark(content, 'mark_shapo'))(ctx, [ctx.parent.killer])
      },
    })
  }
}

@effect({ id: 'effect_mark_sure_hit_and_attack_crit_next_skill', sourceKind: 'petMark' })
export class NextSkillSureHitAndCritical {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_mark_sure_hit_and_attack_crit_next_skill'),
      sourceKind: 'petMark',
      triggers: [T.AfterUseSkillCheck],
      operations: ['setSureHit', 'setSureCrit', { operation: 'removeMark', target: 'self' }],
      apply(ctx) {
        if (!conditions.ownerUsesSkill(ctx)) return
        ops.setSureHit()(ctx, [ctx.parent])
        if (ctx.parent.category !== 'Status') ops.setSureCrit()(ctx, [ctx.parent])
        targets.sourceMark.apply(ops.removeMark())(ctx)
      },
    })
  }
}

@effect({ id: 'effect_skill_reduce_hp_to_one_add_lost_hp_power_max_514', sourceKind: 'skill' })
export class PayLifeForPower {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_skill_reduce_hp_to_one_add_lost_hp_power_max_514'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: ['assign', 'addPower'],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx)) return
        const lost = ctx.parent.pet.currentHp - 1
        targets.ownerPet.property('currentHp').apply(ops.assign(1))(ctx)
        ops.addPower(Math.min(514, lost))(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'effect_ability_raise_atk_spa_1_stage_on_critical_damage_taken', sourceKind: 'petMark' })
export class BoostAfterReceivingCriticalHit {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_ability_raise_atk_spa_1_stage_on_critical_damage_taken'),
      sourceKind: 'petMark',
      triggers: [T.OnDamage],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'atk', direction: 'up' },
        { operation: 'changeStatStage', target: 'self', stat: 'spa', direction: 'up' },
      ],
      apply(ctx) {
        if (!conditions.selfBeDamaged(ctx) || ctx.parent.origin.trigger === 'effect' || !ctx.parent.crit) return
        targets.ownerPet.apply(ops.changeStatStage('atk', 1))(ctx)
        targets.ownerPet.apply(ops.changeStatStage('spa', 1))(ctx)
      },
    })
  }
}

@effect({ id: 'effect_emblem_gain_shamolingyu_on_entry', sourceKind: 'petMark' })
export class GrantDesertField {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('effect_emblem_gain_shamolingyu_on_entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_shamolingyu') }],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return GrantDesertField.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return GrantDesertField.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    GrantDesertField.grant(ctx, content)
  }

  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    GrantDesertField.grant(ctx, content)
  }

  static grant(ctx: Frame<T.OnBattleStart | T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    if (!conditions.ownerIsActive(ctx)) return
    const pet = ctx.read(targets.ownerPet.first())
    const field = mark(content, 'mark_shamolingyu')
    if (pet && !pet.marks.some(m => m.isActive && m.baseId === field.id)) ops.addMark(field)(ctx, [pet])
  }
}

@effect({ id: 'effect_mark_raise_damage_15_percent_below_half_hp', sourceKind: 'petMark' })
export class IncreaseLowHpDamage {
  static create(content: EffectModuleContext) {
    const damagePercent = numberParam({ default: 15, role: 'damagePercent' })
    return defineCodeEffect({
      id: content.id('effect_mark_raise_damage_15_percent_below_half_hp'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      parameters: { damagePercent },
      operations: [{ operation: 'modifyDamage', parameters: { damagePercent } }],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (
          pet &&
          conditions.selfUsesSkill(ctx) &&
          ctx.parent.origin.trigger !== 'effect' &&
          pet.currentHp * 2 < pet.stat.maxHp
        )
          ops.modifyDamage({ percent: damagePercent, delta: 0 })(ctx, [ctx.parent])
      },
    })
  }
}
