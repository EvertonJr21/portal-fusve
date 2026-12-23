/**
 * Tira de um texto o que dá acesso a alguma coisa, antes de guardar no registro
 * de erros (item 149): o código do link dos médicos e os tokens de sessão ou de
 * troca de senha que o Supabase põe no endereço.
 */
export function semSegredos(texto: string): string {
  return texto
    .replace(/(\/consulta\/pareceres\/)[A-Za-z0-9]+/g, '$1[oculto]')
    .replace(/\b((?:access|refresh|provider)_token|token_hash|token|code)=[^&\s#"']+/gi, '$1=[oculto]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[oculto]')
    .replace(/\b[0-9a-f]{64}\b/gi, '[oculto]')
}
