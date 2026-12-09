import { conditions, effect, EffectTrigger as T, on, ops, type NativeEffectContext } from '@arcadia-eternity/content-sdk'

@effect({ id: 'minimum-200-direct-damage', sourceKind: 'skill' })
export class MinimumDirectDamage {
  @on(T.OnBeforeCalculateDamage)
  static apply(ctx: NativeEffectContext<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect') {
      ops.setDamageThreshold({ min: 200 })(ctx, [ctx.parent])
    }
  }
}
