import { describe, expect, it } from 'vitest'
import { grupoDoItem, montarMapaGrupos, ordemGrupo } from './grupoProduto'

describe('grupoProduto', () => {
  const mapa = montarMapaGrupos([
    { cod: '1', cat: 'SONDAS', grupo: 'Material Médico' },
    { cod: '2', cat: 'FILTRO', grupo: 'Material Médico' },
    { cod: '3', cat: 'FILTRO', grupo: 'Equipamentos e Acessórios' },
    { cod: '4', cat: 'FILTRO', grupo: 'Equipamentos e Acessórios' },
    { cod: '5', cat: 'ANTIBIOTICO', grupo: 'Medicamentos' },
  ])

  it('usa o código do produto primeiro', () => {
    expect(grupoDoItem({ cod: '2', cat: 'FILTRO' }, mapa)).toBe('Material Médico')
  })

  it('se a subcategoria do parecer não bate com a do produto, vale a subcategoria', () => {
    expect(grupoDoItem({ cod: '5', cat: 'SONDAS' }, mapa)).toBe('Material Médico')
  })

  it('sem código conhecido, usa o grupo mais comum da subcategoria', () => {
    expect(grupoDoItem({ cod: '99', cat: 'FILTRO' }, mapa)).toBe('Equipamentos e Acessórios')
    expect(grupoDoItem({ cod: '99', cat: 'SONDAS' }, mapa)).toBe('Material Médico')
  })

  it('sem código nem subcategoria conhecidos, cai em Outros', () => {
    expect(grupoDoItem({ cod: '99', cat: '' }, mapa)).toBe('Outros')
  })

  it('ordena na ordem definida', () => {
    expect(['Outros', 'Nutrição', 'Medicamentos', 'Material Médico'].sort(ordemGrupo)).toEqual(['Material Médico', 'Medicamentos', 'Nutrição', 'Outros'])
  })
})
