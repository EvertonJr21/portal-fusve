import { useState } from 'react'
import { CHAVE_DESTINO_WHATSAPP, lerDestinoWhatsApp, type DestinoWhatsApp } from '@/utils/cobranca'

/** Preferência (por navegador) de onde abrir a cobrança pelo WhatsApp. */
export function useDestinoWhatsApp() {
  const [destino, setDestinoState] = useState<DestinoWhatsApp>(lerDestinoWhatsApp)
  const setDestino = (d: DestinoWhatsApp) => {
    setDestinoState(d)
    try {
      localStorage.setItem(CHAVE_DESTINO_WHATSAPP, d)
    } catch {
      // sem armazenamento: vale só nesta tela
    }
  }
  return { destino, setDestino }
}
