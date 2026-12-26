import { boosts, drops } from './stat-stages'
import {
  defineCodeEffect,
  numberParam,
  conditions,
  contexts,
  defineEffectState,
  effect,
  EffectTrigger as T,
  ops,
  targets,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
} from '@arcadia-eternity/content-sdk'

function mark(content: EffectModuleContext, id: string) {
  const prototype = content.marks.get(id)
  if (!prototype) throw new Error('Missing mark ' + id)
  return prototype
}

function has(pet: Pet, id: string) {
  return pet.marks.some(m => m.baseId === id && m.isActive && !m.isSuppressed)
}

@effect({ id: 'freeze-30-or-guaranteed-against-stage-above-two', sourceKind: 'skill' })
export class FreezeBoostedTarget {
  static create(content: EffectModuleContext) {
    const chance = numberParam({ default: 30, role: 'triggerChance', tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('freeze-30-or-guaranteed-against-stage-above-two'),
      sourceKind: 'skill',
      parameters: { chance },
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'skillTarget', parameters: { triggerChance: chance } }],
      markRelations: [
        { operation: 'check', target: 'skillTarget', markId: boosts },
        { operation: 'add', target: 'skillTarget', markId: 'mark_bingdong', parameters: { probability: chance } },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!target || !conditions.selfUsesSkill(ctx)) return
        const boosted = target.marks.some(
          m =>
            m.isActive &&
            !m.isSuppressed &&
            m.baseId.startsWith('stat_stage_') &&
            m.baseId.endsWith('_up') &&
            m.stack > 2,
        )
        if (boosted || conditions.chance(chance)(ctx)) ops.addMark(mark(content, 'mark_bingdong'))(ctx, [target])
      },
    })
  }
}

@effect({ id: 'apply-frostbite-on-hit', sourceKind: 'skill' })
export class ApplyFrostbite {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('apply-frostbite-on-hit'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, 'mark_dongshang'))),
    })
  }
}

@effect({ id: 'add-100-damage-against-frostbite', sourceKind: 'skill' })
export class BonusAgainstFrostbite {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-100-damage-against-frostbite'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: 'mark_dongshang' }],
      when: ctx =>
        Boolean(
          conditions.selfUsesSkill(ctx) &&
          ctx.parent.origin.trigger === 'skill' &&
          has(ctx.parent.target, 'mark_dongshang'),
        ),
      apply: contexts.damage.apply(ops.modifyDamage({ percent: 0, delta: 100 })),
    })
  }
}

@effect({ id: 'apply-strong-bleed-and-heal-50-if-present', sourceKind: 'skill' })
export class RepeatStrongBleed {
  static create(content: EffectModuleContext) {
    const healAmount = numberParam({ default: 50, role: 'heal' })
    return defineCodeEffect({
      id: content.id('apply-strong-bleed-and-heal-50-if-present'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      parameters: { healAmount },
      operations: [
        { operation: 'addMark', target: 'skillTarget' },
        { operation: 'heal', target: 'self', parameters: { heal: healAmount } },
      ],
      markRelations: [
        { operation: 'check', target: 'skillTarget', markId: 'mark_qiangliliuxie' },
        { operation: 'add', target: 'skillTarget', markId: 'mark_qiangliliuxie' },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!target || !conditions.selfUsesSkill(ctx)) return
        const bleeding = has(target, 'mark_qiangliliuxie')
        ops.addMark(mark(content, 'mark_qiangliliuxie'))(ctx, [target])
        if (bleeding) ops.heal(healAmount)(ctx, [ctx.parent.pet])
      },
    })
  }
}

@effect({ id: 'grant-frost-spirit', sourceKind: 'skill' })
export class GrantFrostSpirit {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-frost-spirit'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, content.id('mark_shuangling')))),
    })
  }
}

@effect({ id: 'apply-frozen-blood', sourceKind: 'skill' })
export class ApplyFrozenBlood {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('apply-frozen-blood'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, content.id('mark_xuemaidongjie')))),
    })
  }
}

@effect({ id: 'apply-next-skill-priority-penalty', sourceKind: 'skill' })
export class ApplyPriorityPenalty {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('apply-next-skill-priority-penalty'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, content.id('mark_tianhandidong')))),
    })
  }
}

@effect({ id: 'reduce-next-sorted-skill-priority-by-one', sourceKind: 'petMark' })
export class DelayNextSkill {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('reduce-next-sorted-skill-priority-by-one'),
      sourceKind: 'petMark',
      triggers: [T.BeforeSort],
      operations: ['add', { operation: 'removeMark', target: 'self' }],
      apply(ctx) {
        if (!conditions.ownerUsesSkill(ctx)) return
        contexts.skillUse.property('priority').apply(ops.add(-1))(ctx)
        targets.sourceMark.apply(ops.removeMark())(ctx)
      },
    })
  }
}

function negativeLevels(pet: Pet) {
  return pet.marks.reduce(
    (sum, m) =>
      m.isActive && !m.isSuppressed && m.baseId.startsWith('stat_stage_') && m.baseId.endsWith('_down')
        ? sum + m.stack
        : sum,
    0,
  )
}

@effect({ id: 'clear-negative-stages-and-heal-seven-percent-per-level', sourceKind: 'skill' })
export class RecoverFromWeakening {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('clear-negative-stages-and-heal-seven-percent-per-level'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      markRelations: [{ operation: 'check', target: 'self', markId: drops }],
      operations: [
        { operation: 'clearStatStages', target: 'self' },
        { operation: 'heal', target: 'self' },
      ],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx)) return
        const pet = ctx.parent.pet
        const before = negativeLevels(pet)
        if (!before) return
        ops.clearStatStages({ strategy: 'negative' })(ctx, [pet])
        const cleared = before - negativeLevels(pet)
        if (cleared > 0) ops.heal(Math.floor((pet.stat.maxHp * cleared * 7) / 100))(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'raise-speed-30-or-guaranteed-against-frostbite', sourceKind: 'skill' })
export class SpeedAgainstFrostbite {
  static create(content: EffectModuleContext) {
    const chance = numberParam({ default: 30, role: 'triggerChance', tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('raise-speed-30-or-guaranteed-against-frostbite'),
      sourceKind: 'skill',
      parameters: { chance },
      triggers: [T.BeforeHit],
      operations: [
        {
          operation: 'changeStatStage',
          target: 'self',
          stat: 'spe',
          direction: 'up',
          parameters: { triggerChance: chance },
        },
      ],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: 'mark_dongshang' }],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (
          target &&
          conditions.selfUsesSkill(ctx) &&
          (has(target, 'mark_dongshang') || conditions.chance(chance)(ctx))
        )
          ops.changeStatStage('spe', 1)(ctx, [ctx.parent.pet])
      },
    })
  }
}

@effect({ id: 'apply-frostbite-70-percent', sourceKind: 'skill' })
export class ChanceToFrostbite {
  static create(content: EffectModuleContext) {
    const chance = numberParam({ default: 70, role: 'triggerChance', tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('apply-frostbite-70-percent'),
      sourceKind: 'skill',
      parameters: { chance },
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'skillTarget', parameters: { triggerChance: chance } }],
      markRelations: [
        { operation: 'add', target: 'skillTarget', markId: 'mark_dongshang', parameters: { probability: chance } },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (target && conditions.selfUsesSkill(ctx) && target.element !== 'Ice' && conditions.chance(chance)(ctx))
          ops.addMark(mark(content, 'mark_dongshang'))(ctx, [target])
      },
    })
  }
}

@effect({ id: 'block-freeze', sourceKind: 'petMark' })
export class FreezeImmunity {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('block-freeze'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeAddMark],
      markRelations: [{ operation: 'check', target: 'self', markId: 'mark_bingdong' }],
      operations: ['disableContext'],
      apply(ctx) {
        if (conditions.ownerReceivesMark(ctx) && ctx.parent.baseMark.id === 'mark_bingdong')
          ops.disableContext()(ctx, [ctx.parent])
      },
    })
  }
}

const lastDamaged = defineEffectState({
  id: 'northern-spirit-beasts-community:frost-last-damaged-round',
  type: 'number',
  default: -1,
})

@effect({ id: 'gain-ten-rage-after-undamaged-round', sourceKind: 'petMark', priority: -100 })
export class UndamagedRage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('gain-ten-rage-after-undamaged-round'),
      sourceKind: 'petMark',
      priority: -100,
      triggers: [T.OnDamage, T.TurnEnd],
      operations: [{ operation: 'addRage', target: 'self' }],
      apply(ctx) {
        if (ctx.trigger === T.OnDamage) return UndamagedRage.record(ctx)
        if (ctx.trigger === T.TurnEnd) return UndamagedRage.recover(ctx)
      },
    })
  }

  static record(ctx: Frame<T.OnDamage>) {
    if (conditions.selfBeDamaged(ctx) && (ctx.parent.result?.hpLoss ?? 0) > 0)
      ctx.ops.setEffectState(lastDamaged, ctx.parent.battle.currentTurn)
  }

  static recover(ctx: Frame<T.TurnEnd>) {
    if (conditions.ownerIsActive(ctx) && ctx.getEffectState(lastDamaged) !== ctx.parent.battle.currentTurn)
      targets.ownerPet.apply(ops.addRage(10))(ctx)
  }
}

function grantField(ctx: Frame<T.OnBattleStart | T.OnOwnerSwitchIn>, content: EffectModuleContext) {
  const pet = ctx.read(targets.ownerPet.first())
  const id = content.id('mark_hanshuanglingyu')
  if (pet && conditions.ownerIsActive(ctx) && !has(pet, id)) ops.addMark(mark(content, id))(ctx, [pet])
}

@effect({ id: 'grant-frost-field-on-entry', sourceKind: 'petMark' })
export class EnterFrostField {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-frost-field-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [
        { operation: 'add', target: 'self', markId: content.id('mark_hanshuanglingyu') },
        { operation: 'check', target: 'self', markId: content.id('mark_hanshuanglingyu') },
      ],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return EnterFrostField.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return EnterFrostField.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    grantField(ctx, content)
  }

  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    grantField(ctx, content)
  }
}

@effect({ id: 'increase-critical-damage-fifteen-percent-below-half', sourceKind: 'petMark' })
export class LowHpCriticalDamage {
  static create(content: EffectModuleContext) {
    const damagePercent = numberParam({ default: 15, role: 'damagePercent' })
    return defineCodeEffect({
      id: content.id('increase-critical-damage-fifteen-percent-below-half'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      parameters: { damagePercent },
      operations: [{ operation: 'modifyDamage', parameters: { damagePercent } }],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (
          pet &&
          conditions.selfUsesSkill(ctx) &&
          ctx.parent.origin.trigger === 'skill' &&
          ctx.parent.crit &&
          pet.currentHp * 2 < pet.stat.maxHp
        )
          ops.modifyDamage({ percent: damagePercent, delta: 0 })(ctx, [ctx.parent])
      },
    })
  }
}
