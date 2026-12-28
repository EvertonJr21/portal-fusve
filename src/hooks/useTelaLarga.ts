import { useSyncExternalStore } from 'react'

const CONSULTA = '(min-width: 1280px)'

/** Cabe a lista e o painel de detalhes lado a lado? */
export function useTelaLarga(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const m = window.matchMedia(CONSULTA)
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => window.matchMedia(CONSULTA).matches,
  )
}
