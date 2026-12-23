import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'

/** Sem resposta nesse tempo, mostra "Tentar de novo" em vez de ficar em "Carregando…". */
const ESPERA_SESSAO_MS = 15_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  const [erroSessao, setErroSessao] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  const tentarDeNovo = useCallback(() => {
    setErroSessao(false)
    setLoading(true)
    setTentativa((n) => n + 1)
  }, [])

  useEffect(() => {
    let valendo = true
    const falhou = () => {
      if (!valendo) return
      setErroSessao(true)
      setLoading(false)
    }
    const espera = setTimeout(falhou, ESPERA_SESSAO_MS)
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        clearTimeout(espera)
        if (!valendo) return
        // Sessão vencida ou recusada leva ao login; só falha de rede vira erro.
        if (error && isAuthRetryableFetchError(error)) return falhou()
        setSession(data.session)
        setErroSessao(false)
        setLoading(false)
      })
      .catch(() => {
        clearTimeout(espera)
        falhou()
      })
    return () => {
      valendo = false
      clearTimeout(espera)
    }
  }, [tentativa])

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      if (newSession) setErroSessao(false)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const value = useMemo(
    () => ({
      session,
      loading,
      erroSessao,
      tentarDeNovo,
      signIn: async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return { error: error?.message ?? null }
      },
      signUp: async (email: string, password: string) => {
        const { data, error } = await supabase.auth.signUp({ email, password })
        return { error: error?.message ?? null, precisaConfirmarEmail: !error && !data.session }
      },
      signOut: async () => {
        await supabase.auth.signOut()
      },
      resetPassword: async (email: string) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email)
        return { error: error?.message ?? null }
      },
      setPassword: async (password: string) => {
        const { error } = await supabase.auth.updateUser({ password })
        return { error: error?.message ?? null }
      },
    }),
    [session, loading, erroSessao, tentarDeNovo],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
