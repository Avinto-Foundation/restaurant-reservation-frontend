import { useMemo } from 'react'
import { SHOP_CAMERA } from './camera'
import { SceneCanvas } from './SceneCanvas'
import { buildShop } from './scene'

interface Props {
  wallColor: string
  awningColor: string
}

/** The small shop front in the restaurant's own two colours. */
export function ShopCanvas({ wallColor, awningColor }: Props) {
  const scene = useMemo(
    () => buildShop(wallColor, awningColor),
    [wallColor, awningColor],
  )
  return <SceneCanvas scene={scene} camera={SHOP_CAMERA} />
}
