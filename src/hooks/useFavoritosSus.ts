import { useState } from 'react'

const CHAVE = 'fusve:tabelaSusFavoritos'

function ler(): Set<string> {
  try {
    const lista: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '[]')
    return new Set(Array.isArray(lista) ? lista.filter((x) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

/** Materiais marcados com estrela na Tabela SUS. Ficam só neste navegador. */
export function useFavoritosSus() {
  const [favoritos, setFavoritos] = useState(ler)
  const alternar = (codigo: string) => {
    const novo = new Set(favoritos)
    if (!novo.delete(codigo)) novo.add(codigo)
    setFavoritos(novo)
    try {
      localStorage.setItem(CHAVE, JSON.stringify([...novo]))
    } catch {
      // Navegador sem armazenamento: vale só até fechar a página.
    }
  }
  return { favoritos, alternar }
}
