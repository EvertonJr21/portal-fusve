import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import { AuthProvider } from './components/AuthProvider.tsx'
import { HospitalProvider } from './components/HospitalProvider.tsx'
import { AvisoDeAcesso } from './components/ui/AvisoDeAcesso.tsx'
import { ConfirmProvider } from './components/ui/ConfirmDialog.tsx'
import { ToastProvider } from './components/ui/Toast.tsx'
import { useAuth } from './hooks/useAuth.ts'
import { useMeuPerfil } from './hooks/usePermissoes.ts'
import { aplicarTema } from './hooks/useTema.ts'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './index.css'
import { queryClient } from './lib/queryClient.ts'
import { registrarErro } from './repositories/erroRepository.ts'
import DefinirSenha from './pages/DefinirSenha.tsx'
import Login from './pages/Login.tsx'

/** Link de convite/recuperação de senha do Supabase — vem no hash (`#...type=invite`) ou na query (`?...type=invite`), dependendo do flow. */
function isLinkDeConviteOuRecuperacao(): boolean {
  return (
    /type=invite|type=recovery/.test(window.location.hash) ||
    /type=invite|type=recovery/.test(window.location.search)
  )
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, loading, erroSessao, tentarDeNovo, signOut } = useAuth()
  const { data: perfil } = useMeuPerfil()

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Carregando…
      </div>
    )
  }

  if (erroSessao) {
    return (
      <AvisoDeAcesso
        titulo="Não foi possível abrir sua sessão"
        texto="O portal não conseguiu falar com o servidor. Verifique a internet e tente de novo."
        botao="Tentar de novo"
        onClick={tentarDeNovo}
      />
    )
  }

  if (isLinkDeConviteOuRecuperacao()) return <DefinirSenha />

  if (!session) return <Login />

  if (perfil?.suspensa) {
    return (
      <AvisoDeAcesso
        titulo="Conta suspensa"
        texto="Seu acesso ao portal foi suspenso pelo administrador. Fale com ele para reativar."
        botao="Sair"
        onClick={() => void signOut()}
      />
    )
  }

  return <>{children}</>
}

/** Consulta pública dos pareceres (item 116): /consulta/pareceres/<token>, fora do login. */
const ConsultaPareceres = lazy(() => import('./pages/publico/ConsultaPareceres.tsx'))
const tokenConsulta = /^\/consulta\/pareceres\/([A-Za-z0-9]+)\/?$/.exec(window.location.pathname)?.[1]

aplicarTema()

// Erros fora do React (promessa rejeitada, script) também vão pro registro.
window.addEventListener('error', (e) => void registrarErro(e.message, e.error?.stack ?? `${e.filename}:${e.lineno}`))
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason
  void registrarErro(r?.message ? String(r.message) : String(r), r?.stack ?? '')
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          {tokenConsulta ? (
            <Suspense fallback={<div className="flex min-h-svh items-center justify-center text-sm text-slate-500">Carregando…</div>}>
              <ConsultaPareceres token={tokenConsulta} />
            </Suspense>
          ) : (
            <AuthProvider>
              <AuthGate>
                <HospitalProvider>
                  <BrowserRouter>
                    <App />
                  </BrowserRouter>
                </HospitalProvider>
              </AuthGate>
            </AuthProvider>
          )}
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
