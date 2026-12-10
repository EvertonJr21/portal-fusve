import { Outlet, useLocation } from 'react-router-dom'
import { ModuloGuard } from '@/components/ui/ModuloGuard'
import { PageTransition } from '@/components/ui/PageTransition'
import { AbasModulo, MenuModulo } from './MenuModulo'
import { TopoPagina } from './TopoPagina'
import { comSeletorHospital, type ModuloNav } from './navegacao'

/** Casco de um módulo (item 101): menu do módulo + topo + a página. */
export function ModuloLayout({ modulo }: { modulo: ModuloNav }) {
  const caminho = useLocation().pathname
  return (
    <ModuloGuard modulo={modulo.chave}>
      <div className="flex min-w-0 flex-1 flex-col md:flex-row">
        <MenuModulo modulo={modulo} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopoPagina comHospital={comSeletorHospital(modulo, caminho)} />
          <AbasModulo modulo={modulo} />
          <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 p-3 pb-24 outline-none md:p-6">
            <PageTransition>
              <Outlet />
            </PageTransition>
          </main>
        </div>
      </div>
    </ModuloGuard>
  )
}
