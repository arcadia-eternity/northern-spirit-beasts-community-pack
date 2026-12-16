import {
  conditions,
  effect,
  EffectTrigger as T,
  ops,
  defineCodeEffect,
  type EffectModuleContext,
  contexts,
} from '@arcadia-eternity/content-sdk'

@effect({ id: 'minimum-200-direct-damage', sourceKind: 'skill' })
export class MinimumDirectDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('minimum-200-direct-damage'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx => conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect',
      apply: contexts.damage.apply(ops.setDamageThreshold({ min: 200 })),
    })
  }
}
