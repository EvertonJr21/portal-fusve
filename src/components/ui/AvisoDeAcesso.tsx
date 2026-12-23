import { Button } from './Button'

interface AvisoDeAcessoProps {
  titulo: string
  texto: string
  botao: string
  onClick: () => void
}

/** Tela inteira para quando a pessoa não consegue entrar no portal (sem sessão, conta suspensa). */
export function AvisoDeAcesso({ titulo, texto, botao, onClick }: AvisoDeAcessoProps) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-slate-50 p-4">
      <div role="alert" className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-soft-sm">
        <h1 className="text-lg font-semibold text-slate-800">{titulo}</h1>
        <p className="text-sm text-slate-600">{texto}</p>
        <Button className="mt-1 self-start" onClick={onClick}>
          {botao}
        </Button>
      </div>
    </main>
  )
}
