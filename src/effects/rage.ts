import type { Pet } from '@arcadia-eternity/content-sdk'

// Singles hosts before doubles expose the limit only on the player.
export function rageCap(pet: Pet & { readonly maxRage?: number }) {
  return pet.maxRage ?? pet.owner!.maxRage
}
