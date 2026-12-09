import {
  conditions,
  contexts,
  defineEffectState,
  effect,
  EffectTrigger as T,
  on,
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

function applyOnHit(ctx: Frame<T.OnHit>, content: EffectModuleContext, id: string) {
  const target = ctx.parent.actualTarget
  if (target && conditions.selfUsesSkill(ctx)) ops.addMark(mark(content, id))(ctx, [target])
}

@effect({ id: 'freeze-30-or-guaranteed-against-stage-above-two', sourceKind: 'skill' })
export class FreezeBoostedTarget {
  @on(T.OnHit)
  static freeze(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (!target || !conditions.selfUsesSkill(ctx)) return
    const boosted = target.marks.some(m =>
      m.isActive && !m.isSuppressed && m.baseId.startsWith('stat_stage_') && m.baseId.endsWith('_up') && m.stack > 2,
    )
    if (boosted || conditions.chance(30)(ctx)) ops.addMark(mark(content, 'mark_bingdong'))(ctx, [target])
  }
}

@effect({ id: 'apply-frostbite-on-hit', sourceKind: 'skill' })
export class ApplyFrostbite {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    applyOnHit(ctx, content, 'mark_dongshang')
  }
}

@effect({ id: 'add-100-damage-against-frostbite', sourceKind: 'skill' })
export class BonusAgainstFrostbite {
  @on(T.OnBeforeCalculateDamage)
  static add(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger === 'skill' && has(ctx.parent.target, 'mark_dongshang'))
      ops.modifyDamage({ percent: 0, delta: 100 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'apply-strong-bleed-and-heal-50-if-present', sourceKind: 'skill' })
export class RepeatStrongBleed {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (!target || !conditions.selfUsesSkill(ctx)) return
    const bleeding = has(target, 'mark_qiangliliuxie')
    ops.addMark(mark(content, 'mark_qiangliliuxie'))(ctx, [target])
    if (bleeding) ops.heal(50)(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'grant-frost-spirit', sourceKind: 'skill' })
export class GrantFrostSpirit {
  @on(T.OnHit)
  static grant(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    applyOnHit(ctx, content, content.id('mark_shuangling'))
  }
}

@effect({ id: 'apply-frozen-blood', sourceKind: 'skill' })
export class ApplyFrozenBlood {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    applyOnHit(ctx, content, content.id('mark_xuemaidongjie'))
  }
}

@effect({ id: 'apply-next-skill-priority-penalty', sourceKind: 'skill' })
export class ApplyPriorityPenalty {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    applyOnHit(ctx, content, content.id('mark_tianhandidong'))
  }
}

@effect({ id: 'reduce-next-sorted-skill-priority-by-one', sourceKind: 'petMark' })
export class DelayNextSkill {
  @on(T.BeforeSort)
  static delay(ctx: Frame<T.BeforeSort>) {
    if (!conditions.ownerUsesSkill(ctx)) return
    contexts.skillUse.property('priority').apply(ops.add(-1))(ctx)
    targets.sourceMark.apply(ops.removeMark())(ctx)
  }
}

function negativeLevels(pet: Pet) {
  return pet.marks.reduce((sum, m) => m.isActive && !m.isSuppressed &&
    m.baseId.startsWith('stat_stage_') && m.baseId.endsWith('_down') ? sum + m.stack : sum, 0)
}

@effect({ id: 'clear-negative-stages-and-heal-seven-percent-per-level', sourceKind: 'skill' })
export class RecoverFromWeakening {
  @on(T.BeforeHit)
  static clear(ctx: Frame<T.BeforeHit>) {
    if (!conditions.selfUsesSkill(ctx)) return
    const pet = ctx.parent.pet
    const before = negativeLevels(pet)
    if (!before) return
    ops.clearStatStages({ strategy: 'negative' })(ctx, [pet])
    const cleared = before - negativeLevels(pet)
    if (cleared > 0) ops.heal(Math.floor(pet.stat.maxHp * cleared * 7 / 100))(ctx, [pet])
  }
}

@effect({ id: 'raise-speed-30-or-guaranteed-against-frostbite', sourceKind: 'skill' })
export class SpeedAgainstFrostbite {
  @on(T.BeforeHit)
  static boost(ctx: Frame<T.BeforeHit>) {
    const target = ctx.parent.actualTarget
    if (target && conditions.selfUsesSkill(ctx) && (has(target, 'mark_dongshang') || conditions.chance(30)(ctx)))
      ops.changeStatStage('spe', 1)(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'apply-frostbite-70-percent', sourceKind: 'skill' })
export class ChanceToFrostbite {
  @on(T.OnHit)
  static frostbite(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (target && conditions.selfUsesSkill(ctx) && target.element !== 'Ice' && conditions.chance(70)(ctx))
      ops.addMark(mark(content, 'mark_dongshang'))(ctx, [target])
  }
}

@effect({ id: 'block-freeze', sourceKind: 'petMark' })
export class FreezeImmunity {
  @on(T.OnBeforeAddMark)
  static block(ctx: Frame<T.OnBeforeAddMark>) {
    if (conditions.ownerReceivesMark(ctx) && ctx.parent.baseMark.id === 'mark_bingdong')
      ops.disableContext()(ctx, [ctx.parent])
  }
}

const lastDamaged = defineEffectState({
  id: 'northern-spirit-beasts-community:frost-last-damaged-round', type: 'number', default: -1,
})

@effect({ id: 'gain-ten-rage-after-undamaged-round', sourceKind: 'petMark', priority: -100 })
export class UndamagedRage {
  @on(T.OnDamage)
  static record(ctx: Frame<T.OnDamage>) {
    if (conditions.selfBeDamaged(ctx) && (ctx.parent.result?.hpLoss ?? 0) > 0)
      ctx.ops.setEffectState(lastDamaged, ctx.parent.battle.currentTurn)
  }

  @on(T.TurnEnd)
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
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    grantField(ctx, content)
  }

  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    grantField(ctx, content)
  }
}

@effect({ id: 'increase-critical-damage-fifteen-percent-below-half', sourceKind: 'petMark' })
export class LowHpCriticalDamage {
  @on(T.OnBeforeCalculateDamage)
  static boost(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger === 'skill' &&
        ctx.parent.crit && pet.currentHp * 2 < pet.stat.maxHp)
      ops.modifyDamage({ percent: 15, delta: 0 })(ctx, [ctx.parent])
  }
}
