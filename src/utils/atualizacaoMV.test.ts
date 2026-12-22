import { describe, expect, it } from 'vitest'
import { CONFIG_MV_PADRAO, erroConfigMV, lerConfigMV, linkAgendarMV, linkAtualizarMV } from './atualizacaoMV'
import { arquivosDoPrograma } from './programaMV'

describe('atualização pelo MV', () => {
  it('monta o link que o programa lê, com a sigla do hospital', () => {
    expect(linkAtualizarMV(CONFIG_MV_PADRAO)).toBe('fusve-ocs:atualizar?hospital=HUV&comprador=31&inicio=2025-01-01&fim=2027-12-31')
    expect(linkAtualizarMV({ ...CONFIG_MV_PADRAO, hospital: 'mkr' })).toContain('hospital=HMK')
    expect(new URLSearchParams(linkAgendarMV(CONFIG_MV_PADRAO).split('?')[1]).get('horarios')).toBe('09:00,17:00')
  })

  it('volta ao padrão quando o que está guardado não serve', () => {
    for (const texto of [null, '', 'x', 'null', '{"comprador":"3a"}', '{"comprador":null}', '{"hospital":"toString"}']) expect(lerConfigMV(texto)).toEqual(CONFIG_MV_PADRAO)
    expect(lerConfigMV('{"comprador":"7"}').comprador).toBe('7')
  })

  it('recusa período invertido ou vazio', () => {
    expect(erroConfigMV({ ...CONFIG_MV_PADRAO, inicio: '2028-01-01' })).toMatch(/antes do fim/)
    expect(erroConfigMV({ ...CONFIG_MV_PADRAO, fim: '' })).toMatch(/datas/)
    expect(erroConfigMV({ ...CONFIG_MV_PADRAO, horario2: '' })).toMatch(/horários/)
    expect(erroConfigMV({ ...CONFIG_MV_PADRAO, horario2: '09:00' })).toMatch(/iguais/)
  })

  it('o programa baixado traz todos os arquivos e a configuração da tela', () => {
    const arquivos = arquivosDoPrograma({ ...CONFIG_MV_PADRAO, hospital: 'mkr', comprador: '99', inicio: '2026-01-02', fim: '2026-03-04' })
    for (const nome of ['1 - Instalar.bat', '3 - Atualizar OCs.bat', 'requirements.txt', 'gravador.js', 'mv.py', 'pelo_portal.py', 'ligacao.py', 'agenda.py', 'agendado.py', 'cofre.py', 'entrar_mv.py']) expect(arquivos[nome]).toBeTruthy()
    const ini = arquivos['config.ini']
    expect(ini).toContain('hospital = HMK\r\n')
    expect(ini).toContain('comprador = 99\r\n')
    expect(ini).toContain('periodo_inicio = 02/01/2026\r\n')
    expect(ini).toContain('periodo_fim = 04/03/2026')
    expect(ini).toContain('url_mv = https://')
  })

  it('o config.ini do programa e o padrão da tela são iguais', () => {
    const ini = arquivosDoPrograma({ ...CONFIG_MV_PADRAO, comprador: '1' })['config.ini']
    expect(arquivosDoPrograma(CONFIG_MV_PADRAO)['config.ini']).toBe(ini.replace('comprador = 1\r', 'comprador = 31\r'))
  })
})
