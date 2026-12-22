import { aplicarNoIni, type ConfigMV } from '@/utils/atualizacaoMV'

// O .zip é montado com os próprios arquivos do repositório, então está sempre na
// versão publicada. Só estes tipos entram: relatórios e fotos do MV nunca.
const ARQUIVOS = import.meta.glob<string>('/ferramentas/atualizar-ocs/*.{bat,py,js,ini,txt}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export const PASTA_PROGRAMA = 'Atualizar OCs'

export function arquivosDoPrograma(config: ConfigMV): Record<string, string> {
  const saida: Record<string, string> = {}
  for (const [caminho, conteudo] of Object.entries(ARQUIVOS)) {
    const nome = caminho.split('/').pop()!
    let texto = nome === 'config.ini' ? aplicarNoIni(conteudo, config) : conteudo
    if (/\.(bat|txt|ini)$/.test(nome)) texto = texto.replace(/\r?\n/g, '\r\n') // o Windows exige nos .bat
    saida[nome] = texto
  }
  return saida
}

export async function montarZipPrograma(config: ConfigMV): Promise<Blob> {
  const arquivos = arquivosDoPrograma(config)
  if (!arquivos['1 - Instalar.bat']) throw new Error('Os arquivos do programa não vieram nesta versão do portal.')
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  for (const [nome, texto] of Object.entries(arquivos)) zip.file(`${PASTA_PROGRAMA}/${nome}`, texto)
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
}
