import type { DestinoWhatsApp } from '@/utils/cobranca'

interface EscolhaWhatsAppProps {
  destino: DestinoWhatsApp
  onChange: (d: DestinoWhatsApp) => void
}

/** Escolha de onde abrir o WhatsApp (aplicativo do computador ou WhatsApp Web). */
export function EscolhaWhatsApp({ destino, onChange }: EscolhaWhatsAppProps) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      Abrir WhatsApp no
      <select
        value={destino}
        onChange={(e) => onChange(e.target.value as DestinoWhatsApp)}
        className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700"
      >
        <option value="app">aplicativo do computador (sem abrir abas)</option>
        <option value="web">WhatsApp Web (navegador)</option>
      </select>
    </label>
  )
}
