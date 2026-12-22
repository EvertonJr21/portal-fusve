import { addDias } from './date'

/**
 * Feriados nacionais, mais Carnaval e Corpus Christi (pontos facultativos em
 * que quase todo fornecedor para). Calculados aqui, sem depender de API: as
 * datas fixas estão em lei e as móveis saem da Páscoa. Feriado estadual e
 * municipal fica de fora — os fornecedores são de vários estados.
 */
const FIXOS = new Set(['1-1', '4-21', '5-1', '9-7', '10-12', '11-2', '11-15', '11-20', '12-25'])

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
export function pascoa(ano: number): Date {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return new Date(ano, Math.floor(n / 31) - 1, (n % 31) + 1)
}

const moveisPorAno = new Map<number, Set<string>>()
const chave = (d: Date) => `${d.getMonth() + 1}-${d.getDate()}`

function moveis(ano: number): Set<string> {
  let s = moveisPorAno.get(ano)
  if (!s) {
    const p = pascoa(ano)
    // Carnaval (segunda e terça), Sexta-feira Santa e Corpus Christi.
    s = new Set([-48, -47, -2, 60].map((n) => chave(addDias(p, n))))
    moveisPorAno.set(ano, s)
  }
  return s
}

export function ehFeriado(d: Date): boolean {
  return FIXOS.has(chave(d)) || moveis(d.getFullYear()).has(chave(d))
}
