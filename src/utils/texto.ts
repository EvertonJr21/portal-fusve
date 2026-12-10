/**
 * Singular/plural em português (item 123) — substitui os "OC(s)", "dia(s)", "fornecedor(es)" espalhados pelas telas.
 *
 * Sem a forma plural explícita, cada palavra da expressão vai pro plural pela regra comum:
 * -ão → -ões, -m → -ns, -r/-z/-s → -es, o resto ganha -s ("OC criada" → "OCs criadas").
 * Expressão com palavra que não muda (ex.: "item sem descrição") precisa da forma plural explícita.
 */
function pluralPalavra(p: string): string {
  if (!/[A-Za-zÀ-ú]$/.test(p)) return p
  if (/ão$/.test(p)) return p.replace(/ão$/, 'ões')
  if (/m$/.test(p)) return p.replace(/m$/, 'ns')
  if (/[rz]$/.test(p)) return `${p}es`
  if (/[sx]$/.test(p)) return p
  return `${p}s`
}

/** Só a palavra/expressão, no singular (n = 1) ou no plural. */
export function plural(n: number, singular: string, formaPlural?: string): string {
  if (Math.abs(n) === 1) return singular
  return formaPlural ?? singular.split(' ').map(pluralPalavra).join(' ')
}

/** Número + palavra concordando: contar(1, 'OC') → "1 OC", contar(3, 'OC aberta') → "3 OCs abertas". */
export function contar(n: number, singular: string, formaPlural?: string): string {
  return `${n.toLocaleString('pt-BR')} ${plural(n, singular, formaPlural)}`
}
