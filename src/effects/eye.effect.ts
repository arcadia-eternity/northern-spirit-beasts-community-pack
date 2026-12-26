import {
  conditions,
  defineCodeEffect,
  defineEffectState,
  effect,
  ops,
  targets,
  EffectTrigger as T,
  type NativeEffectContext as Frame,
  type EffectModuleContext,
  type baseMarkId,
  contexts,
  numberParam,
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
    when: conditions.selfUsesSkill,
    apply: targets.skillTarget.apply(ops.addMark(prototype(content, mark))),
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
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('reduce-outgoing-attack-damage-25-percent'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx => conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect',
      apply: contexts.damage.apply(ops.modifyDamage({ percent: -25, delta: 0 })),
    })
  }
}

@effect({ id: 'take-55-damage-at-turn-end', sourceKind: 'petMark' })
export class TurnEndDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('take-55-damage-at-turn-end'),
      sourceKind: 'petMark',
      triggers: [T.TurnEnd],
      when: conditions.ownerIsActive,
      apply: targets.ownerPet.apply(ops.dealDamage(55)),
    })
  }
}

@effect({ id: 'halve-physical-then-special-damage', sourceKind: 'petMark' })
export class PhasedWard {
  static create(content: EffectModuleContext) {
    const damagePercent = numberParam({ default: -50, role: 'damagePercent' })
    return defineCodeEffect({
      id: content.id('halve-physical-then-special-damage'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      parameters: { damagePercent },
      operations: [{ operation: 'modifyDamage', parameters: { damagePercent } }],
      apply(ctx) {
        const ward = ctx.read(targets.sourceMark.first())
        if (!ward || !conditions.selfBeDamaged(ctx) || ctx.parent.origin.trigger === 'effect') return
        const category = ward.duration > 2 ? 'Physical' : 'Special'
        if (ctx.parent.damageType === category)
          ops.modifyDamage({ percent: damagePercent, delta: 0 })(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'heal-next-entrant-quarter', sourceKind: 'petMark' })
export class HealNextEntrant {
  static create(content: EffectModuleContext) {
    const healMaxHpPercent = numberParam({ default: 25, role: 'healMaxHpPercent' })
    return defineCodeEffect({
      parameters: { healMaxHpPercent },
      id: content.id('heal-next-entrant-quarter'),
      sourceKind: 'petMark',
      triggers: [T.OnOwnerSwitchIn],
      operations: [
        { operation: 'healByMaxHp', target: 'self', parameters: { healMaxHpPercent } },
        { operation: 'removeMark', target: 'self' },
      ],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (pet) ops.healByMaxHp(healMaxHpPercent)(ctx, [pet])
        targets.sourceMark.apply(ops.removeMark())(ctx)
      },
    })
  }
}

@effect({ id: 'copy-statuses-on-successful-action', sourceKind: 'petMark' })
export class CopyStatuses {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('copy-statuses-on-successful-action'),
      sourceKind: 'petMark',
      triggers: [T.AfterUseSkillCheck],
      operations: [{ operation: 'addMark', target: 'opponent' }],
      markRelations: [
        { operation: 'check', target: 'self', mark: { tag: 'exceptional' } },
        { operation: 'add', target: 'opponent', mark: { tag: 'exceptional' } },
      ],
      apply(ctx) {
        if (!conditions.ownerUsesSkill(ctx)) return
        const opponent = ctx.read(targets.opponentActive.first())
        if (!opponent) return
        for (const mark of ctx.parent.pet.marks) {
          if (mark.isActive && !mark.isSuppressed && mark.tags.includes('exceptional'))
            ops.addMark(mark.base, { stack: mark.stack, duration: mark.duration })(ctx, [opponent])
        }
      },
    })
  }
}

@effect({ id: 'grant-fusulingyu-on-entry', sourceKind: 'petMark' })
export class GrantRecoveryField {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-fusulingyu-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [
        { operation: 'check', target: 'self', markId: content.id('mark_fusulingyu') },
        { operation: 'add', target: 'self', markId: content.id('mark_fusulingyu') },
      ],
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
  static create(content: EffectModuleContext) {
    const healMaxHpPercent = numberParam({ default: 9, role: 'healMaxHpPercent' })
    return defineCodeEffect({
      parameters: { healMaxHpPercent },
      id: content.id('heal-9-percent-below-half-at-turn-end'),
      sourceKind: 'petMark',
      triggers: [T.TurnEnd],
      operations: [{ operation: 'healByMaxHp', target: 'self', parameters: { healMaxHpPercent } }],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (pet && conditions.ownerIsActive(ctx) && pet.currentHp * 2 < pet.stat.maxHp)
          ops.healByMaxHp(healMaxHpPercent)(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'heal-13-percent-when-damaged-below-13-percent', sourceKind: 'petMark' })
export class LowHealthRecovery {
  static create(content: EffectModuleContext) {
    const healMaxHpPercent = numberParam({ default: 13, role: 'healMaxHpPercent' })
    return defineCodeEffect({
      parameters: { healMaxHpPercent },
      id: content.id('heal-13-percent-when-damaged-below-13-percent'),
      sourceKind: 'petMark',
      triggers: [T.OnDamage],
      operations: [{ operation: 'healByMaxHp', target: 'self', parameters: { healMaxHpPercent } }],
      apply(ctx) {
        const pet = ctx.parent.target
        if (conditions.selfBeDamaged(ctx) && pet.currentHp > 0 && pet.currentHp * 100 < 13 * pet.stat.maxHp)
          ops.healByMaxHp(healMaxHpPercent)(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'add-65-fixed-damage', sourceKind: 'skill' })
export class AddFixedDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-65-fixed-damage'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx => conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect',
      apply: contexts.damage.apply(ops.modifyDamage({ percent: 0, delta: 65 })),
    })
  }
}

const drained = defineEffectState({ id: 'northern-spirit-beasts-community:drained-hp', type: 'number', default: 0 })

function drain(content: EffectModuleContext, behavior: string, amount: (ctx: Frame<T.BeforeHit>) => number) {
  return defineCodeEffect({
    id: content.id(behavior),
    sourceKind: 'skill',
    triggers: [T.BeforeHit, T.OnBeforeCalculateDamage, T.OnHit],
    operations: ['modifyDamage', { operation: 'heal', target: 'self' }],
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
  static create(content: EffectModuleContext) {
    const damage = numberParam({ default: 65, role: 'damage' })
    const rageGain = numberParam({ default: 15, role: 'rageGain' })
    return defineCodeEffect({
      id: content.id('pay-65-hp-gain-15-rage-above-half'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      parameters: { damage, rageGain },
      operations: [
        { operation: 'dealDamage', target: 'self', parameters: { damage } },
        { operation: 'addRage', target: 'selfPlayer', parameters: { rageGain } },
      ],
      apply(ctx) {
        const pet = ctx.parent.pet
        if (conditions.selfUsesSkill(ctx) && pet.currentHp * 2 > pet.stat.maxHp) {
          ops.dealDamage(damage)(ctx, [pet])
          ops.addRage(rageGain)(ctx, [ctx.parent.origin])
        }
      },
    })
  }
}

@effect({ id: 'heal-half-current-health', sourceKind: 'skill' })
export class HealHalfCurrentHealth {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('heal-half-current-health'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'heal', target: 'self' }],
      apply(ctx) {
        const pet = ctx.parent.pet
        if (conditions.selfUsesSkill(ctx)) ops.heal(Math.floor(pet.currentHp / 2))(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'heal-both-half-max-health', sourceKind: 'skill' })
export class HealBoth {
  static create(content: EffectModuleContext) {
    const healMaxHpPercent = numberParam({ default: 50, role: 'healMaxHpPercent' })
    return defineCodeEffect({
      parameters: { healMaxHpPercent },
      id: content.id('heal-both-half-max-health'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [
        { operation: 'healByMaxHp', target: 'self', parameters: { healMaxHpPercent } },
        { operation: 'healByMaxHp', target: 'opponent', parameters: { healMaxHpPercent } },
      ],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx)) return
        for (const pet of [ctx.parent.pet, ctx.read(targets.opponentActive.first())]) {
          if (pet) ops.healByMaxHp(healMaxHpPercent)(ctx, [pet])
        }
      },
    })
  }
}
