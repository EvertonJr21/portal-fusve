import { lazy as lazyReact, Suspense, type ComponentType } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AdminLayout } from '@/components/admin/AdminLayout'
import { BarraModulos } from '@/components/layout/BarraModulos'
import { ModuloLayout } from '@/components/layout/ModuloLayout'
import { NAV_MODULOS } from '@/components/layout/navegacao'
import { TopoPagina } from '@/components/layout/TopoPagina'
import { HistoricoConsultasProvider } from '@/components/pareceres/HistoricoConsultasProvider'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { PaletaComandos } from '@/components/ui/PaletaComandos'
import { PageTransition } from '@/components/ui/PageTransition'
import { SkeletonRows } from '@/components/ui/Skeleton'

/**
 * Se o portal foi atualizado com a tela aberta, o navegador pede um arquivo
 * da versão antiga que não existe mais ("Failed to fetch dynamically imported
 * module"). Nesse caso recarrega a página uma vez, em vez de mostrar erro (item 113).
 */
function lazy<T extends ComponentType<unknown>>(carregar: () => Promise<{ default: T }>) {
  return lazyReact(() =>
    carregar().catch((err: unknown) => {
      const chave = 'fusve:recarregouVersao'
      let ultima = 0
      try {
        ultima = Number(sessionStorage.getItem(chave) ?? 0)
      } catch {
        /* sem storage */
      }
      if (Date.now() - ultima > 30_000) {
        try {
          sessionStorage.setItem(chave, String(Date.now()))
        } catch {
          /* sem storage */
        }
        window.location.reload()
        return new Promise<{ default: T }>(() => {})
      }
      throw err
    }),
  )
}

// Cada tela é baixada só quando é aberta (item 9 da revisão) — a abertura do portal fica mais leve.
const UsuarioDetalhe = lazy(() => import('@/pages/admin/UsuarioDetalhe'))
const AdminVisaoGeral = lazy(() => import('@/pages/admin/VisaoGeral'))
const AdminUsuarios = lazy(() => import('@/pages/admin/Usuarios'))
const AdminPermissoes = lazy(() => import('@/pages/admin/Permissoes'))
const AdminAtividade = lazy(() => import('@/pages/admin/Atividade'))
const AdminErros = lazy(() => import('@/pages/admin/Erros'))
const AdminLinks = lazy(() => import('@/pages/admin/LinksPareceres'))
const AdminBackup = lazy(() => import('@/pages/admin/Backup'))
const Exportar = lazy(() => import('@/pages/ocs/Exportar'))
const FornecedorDetalhe = lazy(() => import('@/pages/ocs/FornecedorDetalhe'))
const Fornecedores = lazy(() => import('@/pages/ocs/Fornecedores'))
const Importar = lazy(() => import('@/pages/ocs/Importar'))
const AtualizacaoMV = lazy(() => import('@/pages/ocs/AtualizacaoMV'))
const Metricas = lazy(() => import('@/pages/ocs/Metricas'))
const OrdensDeCompra = lazy(() => import('@/pages/ocs/OrdensDeCompra'))
const OCDetalhe = lazy(() => import('@/pages/ocs/OCDetalhe'))
const SolicitacaoDetalhe = lazy(() => import('@/pages/ocs/SolicitacaoDetalhe'))
const Solicitacoes = lazy(() => import('@/pages/ocs/Solicitacoes'))
const Modulos = lazy(() => import('@/pages/Modulos'))
const Calendario = lazy(() => import('@/pages/opmes/Calendario'))
const Gestao = lazy(() => import('@/pages/opmes/Gestao'))
const TabelaSus = lazy(() => import('@/pages/opmes/TabelaSus'))
const OpmeDetalhe = lazy(() => import('@/pages/opmes/OpmeDetalhe'))
const Cadastrar = lazy(() => import('@/pages/pareceres/Cadastrar'))
const Base = lazy(() => import('@/pages/pareceres/Base'))
const ParecerDetalhe = lazy(() => import('@/pages/pareceres/ParecerDetalhe'))
const ProdutoDetalhe = lazy(() => import('@/pages/pareceres/ProdutoDetalhe'))
const Consultar = lazy(() => import('@/pages/pareceres/Consultar'))
const DashboardPareceres = lazy(() => import('@/pages/pareceres/Dashboard'))
const TabelaMestre = lazy(() => import('@/pages/contratos/TabelaMestre'))
const ContratoDetalhe = lazy(() => import('@/pages/contratos/ContratoDetalhe'))
const RelatorioGerencial = lazy(() => import('@/pages/contratos/RelatorioGerencial'))
const GerarCotacao = lazy(() => import('@/pages/cotacoes/GerarCotacao'))

const [NAV_OCS, NAV_PARECERES, NAV_CONTRATOS, NAV_OPMES, NAV_COTACOES] = (['ocs', 'pareceres', 'contratos', 'opmes', 'cotacoes'] as const).map(
  (chave) => NAV_MODULOS.find((m) => m.chave === chave)!,
)

function PareceresLayout() {
  return (
    <HistoricoConsultasProvider>
      <ModuloLayout modulo={NAV_PARECERES} />
    </HistoricoConsultasProvider>
  )
}

/** Telas fora dos módulos (início, admin): só o topo + a página. */
function TelaSolta({ titulo, children, topoNoComputador = true }: { titulo?: string; children: React.ReactNode; topoNoComputador?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className={topoNoComputador ? '' : 'md:hidden'}>
        <TopoPagina titulo={titulo} />
      </div>
      <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 pb-20 outline-none md:pb-0">
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  )
}

/** Endereço antigo da ficha do fornecedor (`/ocs/ranking/:id`) leva à página nova. */
function RedirecionaFornecedor() {
  const { fornecedorId } = useParams()
  return <Navigate to={`/ocs/fornecedores/${fornecedorId}`} replace />
}

export default function App() {
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-svh">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-blue-700 focus:shadow-soft-lg"
      >
        Pular para o conteúdo
      </a>
      <BarraModulos />
      <PaletaComandos />
      <div className="flex min-w-0 flex-1">
        <ErrorBoundary chave={pathname}>
        <Suspense fallback={<div className="flex-1 p-6"><SkeletonRows /></div>}>
        <Routes>
          <Route
            path="/"
            element={
              <TelaSolta topoNoComputador={false}>
                <Modulos />
              </TelaSolta>
            }
          />

          <Route path="/usuarios" element={<Navigate to="/admin" replace />} />

          <Route
            path="/admin"
            element={
              <TelaSolta titulo="Administração">
                <AdminLayout />
              </TelaSolta>
            }
          >
            <Route index element={<AdminVisaoGeral />} />
            <Route path="usuarios" element={<AdminUsuarios />} />
            <Route path="usuarios/:userId" element={<UsuarioDetalhe />} />
            <Route path="permissoes" element={<AdminPermissoes />} />
            <Route path="atividade" element={<AdminAtividade />} />
            <Route path="erros" element={<AdminErros />} />
            <Route path="links" element={<AdminLinks />} />
            <Route path="backup" element={<AdminBackup />} />
          </Route>

          <Route path="/ocs" element={<ModuloLayout modulo={NAV_OCS} />}>
            {/* Telas antigas (item 82) redirecionam pra onde o conteúdo foi parar. */}
            <Route index element={<Navigate to="/ocs/ordens" replace />} />
            <Route path="executivo" element={<Navigate to="/ocs/metricas" replace />} />
            <Route path="ordens" element={<OrdensDeCompra />} />
            <Route path="ordens/:ocId" element={<OCDetalhe />} />
            <Route path="solicitacoes" element={<Solicitacoes />} />
            <Route path="solicitacoes/:solId" element={<SolicitacaoDetalhe />} />
            <Route path="fornecedores" element={<Navigate to="/ocs/ordens" replace />} />
            <Route path="ranking" element={<Navigate to="/ocs/metricas?aba=fornecedores" replace />} />
            <Route path="ranking/:fornecedorId" element={<RedirecionaFornecedor />} />
            <Route path="fornecedores/:fornecedorId" element={<FornecedorDetalhe />} />
            <Route path="cadastro-fornecedores" element={<Fornecedores />} />
            <Route path="sla" element={<Navigate to="/ocs/metricas" replace />} />
            <Route path="causas" element={<Navigate to="/ocs/ordens" replace />} />
            <Route path="metricas" element={<Metricas />} />
            <Route path="importar" element={<Importar />} />
            <Route path="atualizacao-mv" element={<AtualizacaoMV />} />
            <Route path="exportar" element={<Exportar />} />
          </Route>

          <Route path="/pareceres" element={<PareceresLayout />}>
            <Route index element={<Consultar />} />
            <Route path="cadastrar" element={<Cadastrar />} />
            <Route path="base" element={<Base />} />
            <Route path="base/:cod" element={<ParecerDetalhe />} />
            <Route path="produto/:cod" element={<ProdutoDetalhe />} />
            <Route path="marcas-sugeridas" element={<Navigate to="/pareceres" replace />} />
            <Route path="dashboard" element={<DashboardPareceres />} />
          </Route>

          <Route path="/contratos" element={<ModuloLayout modulo={NAV_CONTRATOS} />}>
            <Route index element={<TabelaMestre />} />
            <Route path="relatorio" element={<RelatorioGerencial />} />
            <Route path=":contratoId" element={<ContratoDetalhe />} />
          </Route>

          <Route path="/opmes" element={<ModuloLayout modulo={NAV_OPMES} />}>
            <Route index element={<Calendario />} />
            <Route path="gestao" element={<Gestao />} />
            <Route path="tabela-sus" element={<TabelaSus />} />
            <Route path=":opmeId" element={<OpmeDetalhe />} />
          </Route>

          <Route path="/cotacoes" element={<ModuloLayout modulo={NAV_COTACOES} />}>
            <Route index element={<GerarCotacao />} />
          </Route>


          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  )
}
