// Edge Function `consulta-pareceres-pdf` — item 116 do backlog.
//
// Abre o PDF de um parecer pra quem está na consulta pública (link dos
// médicos, sem login). Recebe { token, anexoId } (PDF de uma marca) ou
// { token, cod } (PDF geral antigo do parecer), confere se o link existe e
// não foi revogado, e devolve uma URL assinada de 5 minutos do bucket
// privado `pareceres-pdfs`. Sem token válido, nada sai.
//
// Publicar: Supabase → Edge Functions → Deploy a new function → Via Editor,
// nome `consulta-pareceres-pdf`, colar este arquivo. Em Settings da function,
// desligar "Verify JWT" (quem chama não tem login).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  let body: { token?: unknown; anexoId?: unknown; cod?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Pedido inválido.' }, 400)
  }
  const token = typeof body.token === 'string' ? body.token : ''
  if (!token) return json({ error: 'Link inválido.' }, 403)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: link } = await admin
    .from('links_consulta_pareceres')
    .select('id')
    .eq('token', token)
    .is('revogado_em', null)
    .maybeSingle()
  if (!link) return json({ error: 'Este link não está mais ativo.' }, 403)

  let path: string | null = null
  if (typeof body.anexoId === 'string') {
    const { data } = await admin
      .from('parecer_anexos')
      .select('pdf_path, parecer:pareceres!inner(cod)')
      .eq('id', body.anexoId)
      .is('deleted_at', null)
      .is('parecer.deleted_at', null)
      .maybeSingle()
    path = data?.pdf_path ?? null
  } else if (typeof body.cod === 'string') {
    const { data } = await admin.from('pareceres').select('pdf_path').eq('cod', body.cod).is('deleted_at', null).maybeSingle()
    path = data?.pdf_path ?? null
  }
  if (!path) return json({ error: 'PDF não encontrado.' }, 404)

  const { data: assinada, error } = await admin.storage.from('pareceres-pdfs').createSignedUrl(path, 300)
  if (error || !assinada) return json({ error: 'Não foi possível abrir o PDF.' }, 500)
  return json({ url: assinada.signedUrl }, 200)
})
