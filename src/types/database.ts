/**
 * Gerado por `mcp__supabase__generate_typescript_types` (equivalente real a
 * `supabase gen types typescript`) em 17/09/2026 — primeira vez que esse
 * comando roda de verdade contra o schema de produção (a CLI exigia
 * `supabase login` interativo, indisponível neste ambiente; o MCP não tem
 * essa limitação). Substitui a versão escrita manualmente em 30/08/2026 a
 * partir de `information_schema.columns` (ver item 2 do backlog).
 *
 * Achado ao comparar com a versão manual: `ocs.solicitacao_id` não tem FK
 * de verdade pra `sols.id` no banco (só era documentado como se tivesse) —
 * o vínculo OC↔Solicitação é mantido pela aplicação, não pelo Postgres.
 *
 * Referência/conferência — os hooks (`src/hooks/use*.ts`) continuam
 * mapeando snake_case → camelCase manualmente pros tipos de domínio em
 * `src/types/index.ts`; regenerar este arquivo sempre que o schema mudar.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_auditoria: {
        Row: {
          acao: string
          alvo_email: string
          alvo_id: string | null
          ator_email: string
          ator_id: string | null
          created_at: string
          detalhe: string
          id: number
        }
        Insert: {
          acao: string
          alvo_email?: string
          alvo_id?: string | null
          ator_email?: string
          ator_id?: string | null
          created_at?: string
          detalhe?: string
          id?: never
        }
        Update: {
          acao?: string
          alvo_email?: string
          alvo_id?: string | null
          ator_email?: string
          ator_id?: string | null
          created_at?: string
          detalhe?: string
          id?: never
        }
        Relationships: []
      }
      links_consulta_pareceres: {
        Row: {
          acessos: number
          criado_em: string
          criado_por: string | null
          id: string
          nome: string
          revogado_em: string | null
          token: string
          ultimo_acesso: string | null
        }
        Insert: {
          acessos?: number
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string
          revogado_em?: string | null
          token?: string
          ultimo_acesso?: string | null
        }
        Update: {
          acessos?: number
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string
          revogado_em?: string | null
          token?: string
          ultimo_acesso?: string | null
        }
        Relationships: []
      }
      contrato_comodatos: {
        Row: {
          contrato_id: string
          created_at: string
          data_instalacao: string | null
          deleted_at: string | null
          equipamento: string
          fabricante_modelo: string
          id: string
          local_instalacao: string
          numero_serie: string
          observacao: string
          patrimonio: string
          quantidade: number
          updated_at: string
          valor_estimado: number | null
        }
        Insert: {
          contrato_id: string
          created_at?: string
          data_instalacao?: string | null
          deleted_at?: string | null
          equipamento: string
          fabricante_modelo?: string
          id?: string
          local_instalacao?: string
          numero_serie?: string
          observacao?: string
          patrimonio?: string
          quantidade?: number
          updated_at?: string
          valor_estimado?: number | null
        }
        Update: {
          contrato_id?: string
          created_at?: string
          data_instalacao?: string | null
          deleted_at?: string | null
          equipamento?: string
          fabricante_modelo?: string
          id?: string
          local_instalacao?: string
          numero_serie?: string
          observacao?: string
          patrimonio?: string
          quantidade?: number
          updated_at?: string
          valor_estimado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "contrato_comodatos_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id"]
          },
        ]
      }
      contrato_produtos: {
        Row: {
          capacidade_fornecimento: number | null
          capacidade_periodo: string | null
          cod_soulmv: string | null
          contrato_id: string
          created_at: string | null
          deleted_at: string | null
          descricao: string
          id: string
          meio_pagamento: string | null
          moq: number | null
          preco_unitario: number
          sku: string | null
          unidade: string | null
          updated_at: string | null
        }
        Insert: {
          capacidade_fornecimento?: number | null
          capacidade_periodo?: string | null
          cod_soulmv?: string | null
          contrato_id: string
          created_at?: string | null
          deleted_at?: string | null
          descricao: string
          id?: string
          meio_pagamento?: string | null
          moq?: number | null
          preco_unitario?: number
          sku?: string | null
          unidade?: string | null
          updated_at?: string | null
        }
        Update: {
          capacidade_fornecimento?: number | null
          capacidade_periodo?: string | null
          cod_soulmv?: string | null
          contrato_id?: string
          created_at?: string | null
          deleted_at?: string | null
          descricao?: string
          id?: string
          meio_pagamento?: string | null
          moq?: number | null
          preco_unitario?: number
          sku?: string | null
          unidade?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contrato_produtos_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id"]
          },
        ]
      }
      contratos: {
        Row: {
          aviso_renovacao_dias: number | null
          classificacao: string | null
          condicao_pagamento: string
          contato_email: string | null
          contato_nome: string | null
          contato_whatsapp: string | null
          created_at: string | null
          deleted_at: string | null
          fornecedor_cnpj: string | null
          fornecedor_nome: string
          frete_tipo: string | null
          gatilho_desconto: string | null
          horario_cutoff: string | null
          hospital_id: string
          id: string
          observacoes: string | null
          origem_embarque: string | null
          owner_id: string | null
          pdf_nome: string | null
          pdf_path: string | null
          prazo_medio_dias: number | null
          reajuste_regra: string | null
          renovacao_automatica: boolean | null
          status: string
          tipo: string
          titulo: string
          tolerancia_atraso_dias: number | null
          updated_at: string | null
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        Insert: {
          aviso_renovacao_dias?: number | null
          classificacao?: string | null
          condicao_pagamento?: string
          contato_email?: string | null
          contato_nome?: string | null
          contato_whatsapp?: string | null
          created_at?: string | null
          deleted_at?: string | null
          fornecedor_cnpj?: string | null
          fornecedor_nome: string
          frete_tipo?: string | null
          gatilho_desconto?: string | null
          horario_cutoff?: string | null
          hospital_id?: string
          id?: string
          observacoes?: string | null
          origem_embarque?: string | null
          owner_id?: string | null
          pdf_nome?: string | null
          pdf_path?: string | null
          prazo_medio_dias?: number | null
          reajuste_regra?: string | null
          renovacao_automatica?: boolean | null
          status?: string
          tipo?: string
          titulo?: string
          tolerancia_atraso_dias?: number | null
          updated_at?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          aviso_renovacao_dias?: number | null
          classificacao?: string | null
          condicao_pagamento?: string
          contato_email?: string | null
          contato_nome?: string | null
          contato_whatsapp?: string | null
          created_at?: string | null
          deleted_at?: string | null
          fornecedor_cnpj?: string | null
          fornecedor_nome?: string
          frete_tipo?: string | null
          gatilho_desconto?: string | null
          horario_cutoff?: string | null
          hospital_id?: string
          id?: string
          observacoes?: string | null
          origem_embarque?: string | null
          owner_id?: string | null
          pdf_nome?: string | null
          pdf_path?: string | null
          prazo_medio_dias?: number | null
          reajuste_regra?: string | null
          renovacao_automatica?: boolean | null
          status?: string
          tipo?: string
          titulo?: string
          tolerancia_atraso_dias?: number | null
          updated_at?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: []
      }
      erros_app: {
        Row: {
          created_at: string
          detalhe: string
          id: string
          mensagem: string
          navegador: string
          url: string
          user_email: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          detalhe?: string
          id?: string
          mensagem: string
          navegador?: string
          url?: string
          user_email?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detalhe?: string
          id?: string
          mensagem?: string
          navegador?: string
          url?: string
          user_email?: string
          user_id?: string | null
        }
        Relationships: []
      }
      forns: {
        Row: {
          cnpj: string | null
          contato_nome: string | null
          created_at: string | null
          deleted_at: string | null
          email: string | null
          id: number
          nome: string
          updated_at: string | null
          wpp: string | null
        }
        Insert: {
          cnpj?: string | null
          contato_nome?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          id: number
          nome: string
          updated_at?: string | null
          wpp?: string | null
        }
        Update: {
          cnpj?: string | null
          contato_nome?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          id?: number
          nome?: string
          updated_at?: string | null
          wpp?: string | null
        }
        Relationships: []
      }
      historico_alteracoes: {
        Row: {
          campo: string
          created_at: string
          de: string | null
          id: number
          para: string | null
          registro_id: string
          tabela: string
          user_email: string
          user_id: string | null
        }
        Insert: {
          campo: string
          created_at?: string
          de?: string | null
          id?: number
          para?: string | null
          registro_id: string
          tabela: string
          user_email?: string
          user_id?: string | null
        }
        Update: {
          campo?: string
          created_at?: string
          de?: string | null
          id?: number
          para?: string | null
          registro_id?: string
          tabela?: string
          user_email?: string
          user_id?: string | null
        }
        Relationships: []
      }
      hist_oc: {
        Row: {
          canal: string | null
          created_at: string | null
          hid: number
          oc_id: number | null
          respondido_em: string | null
          resposta: string | null
          tipo: string | null
          ts: number | null
        }
        Insert: {
          canal?: string | null
          created_at?: string | null
          hid?: number
          oc_id?: number | null
          respondido_em?: string | null
          resposta?: string | null
          tipo?: string | null
          ts?: number | null
        }
        Update: {
          canal?: string | null
          created_at?: string | null
          hid?: number
          oc_id?: number | null
          respondido_em?: string | null
          resposta?: string | null
          tipo?: string | null
          ts?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hist_oc_oc_id_fkey"
            columns: ["oc_id"]
            isOneToOne: false
            referencedRelation: "ocs"
            referencedColumns: ["id"]
          },
        ]
      }
      marcas_sugeridas: {
        Row: {
          cat: string
          marcas: string[]
          owner_id: string
          updated_at: string | null
        }
        Insert: {
          cat: string
          marcas?: string[]
          owner_id?: string
          updated_at?: string | null
        }
        Update: {
          cat?: string
          marcas?: string[]
          owner_id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      importacoes: {
        Row: {
          arquivos: string[]
          atualizadas: number
          created_at: string
          detalhes: string[]
          falhas: number
          hospital_id: string
          id: number
          ignoradas: number
          novas: number
          origem: string
          resumo: string
          sem_mudanca: number
          situacao: string
          tipo: string
          user_email: string
          user_id: string | null
        }
        Insert: {
          arquivos?: string[]
          atualizadas?: number
          created_at?: string
          detalhes?: string[]
          falhas?: number
          hospital_id: string
          id?: number
          ignoradas?: number
          novas?: number
          origem?: string
          resumo?: string
          sem_mudanca?: number
          situacao: string
          tipo: string
          user_email?: string
          user_id?: string | null
        }
        Update: {
          arquivos?: string[]
          atualizadas?: number
          created_at?: string
          detalhes?: string[]
          falhas?: number
          hospital_id?: string
          id?: number
          ignoradas?: number
          novas?: number
          origem?: string
          resumo?: string
          sem_mudanca?: number
          situacao?: string
          tipo?: string
          user_email?: string
          user_id?: string | null
        }
        Relationships: []
      }
      oc_entradas: {
        Row: {
          created_at: string
          data: string | null
          numero: string
          oc_id: number
        }
        Insert: {
          created_at?: string
          data?: string | null
          numero: string
          oc_id: number
        }
        Update: {
          created_at?: string
          data?: string | null
          numero?: string
          oc_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "oc_entradas_oc_id_fkey"
            columns: ["oc_id"]
            isOneToOne: false
            referencedRelation: "ocs"
            referencedColumns: ["id"]
          },
        ]
      }
      ocs: {
        Row: {
          cobrado: boolean | null
          created_at: string | null
          data_entrega_real_date: string | null
          data_entrega_origem: string | null
          data_parcial_date: string | null
          entrada_mv: string
          qtd_entradas: number
          data_solic_date: string | null
          deleted_at: string | null
          dias_atraso: number | null
          estoque: string | null
          fornecedor_id: number | null
          fornecedor_nome: string | null
          hospital_id: string | null
          id: number
          motivo_atraso: string | null
          owner_id: string | null
          previsao_descumprida: boolean | null
          previsao_forn_date: string | null
          previsao_forn2_date: string | null
          proxima_acao: string | null
          sit: string | null
          solicitacao_id: number | null
          ultima_movimentacao_date: string | null
          updated_at: string | null
        }
        Insert: {
          cobrado?: boolean | null
          created_at?: string | null
          data_entrega_real_date?: string | null
          data_entrega_origem?: string | null
          data_parcial_date?: string | null
          entrada_mv?: string
          qtd_entradas?: number
          data_solic_date?: string | null
          deleted_at?: string | null
          dias_atraso?: number | null
          estoque?: string | null
          fornecedor_id?: number | null
          fornecedor_nome?: string | null
          hospital_id?: string | null
          id: number
          motivo_atraso?: string | null
          owner_id?: string | null
          previsao_descumprida?: boolean | null
          previsao_forn_date?: string | null
          previsao_forn2_date?: string | null
          proxima_acao?: string | null
          sit?: string | null
          solicitacao_id?: number | null
          ultima_movimentacao_date?: string | null
          updated_at?: string | null
        }
        Update: {
          cobrado?: boolean | null
          created_at?: string | null
          data_entrega_real_date?: string | null
          data_entrega_origem?: string | null
          data_parcial_date?: string | null
          entrada_mv?: string
          qtd_entradas?: number
          data_solic_date?: string | null
          deleted_at?: string | null
          dias_atraso?: number | null
          estoque?: string | null
          fornecedor_id?: number | null
          fornecedor_nome?: string | null
          hospital_id?: string | null
          id?: number
          motivo_atraso?: string | null
          owner_id?: string | null
          previsao_descumprida?: boolean | null
          previsao_forn_date?: string | null
          previsao_forn2_date?: string | null
          proxima_acao?: string | null
          sit?: string | null
          solicitacao_id?: number | null
          ultima_movimentacao_date?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      opmes: {
        Row: {
          created_at: string | null
          data_cirurgia: string
          deleted_at: string | null
          fornecedor_id: number | null
          hospital_id: string
          id: string
          observacao: string | null
          owner_id: string | null
          paciente: string
          status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          data_cirurgia: string
          deleted_at?: string | null
          fornecedor_id?: number | null
          hospital_id: string
          id?: string
          observacao?: string | null
          owner_id?: string | null
          paciente: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          data_cirurgia?: string
          deleted_at?: string | null
          fornecedor_id?: number | null
          hospital_id?: string
          id?: string
          observacao?: string | null
          owner_id?: string | null
          paciente?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opmes_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "forns"
            referencedColumns: ["id"]
          },
        ]
      }
      parecer_anexos: {
        Row: {
          categoria: string
          created_at: string | null
          deleted_at: string | null
          id: string
          marca: string
          nome_arquivo: string
          parecer_cod: string
          pdf_path: string
          updated_at: string | null
        }
        Insert: {
          categoria: string
          created_at?: string | null
          deleted_at?: string | null
          id?: string
          marca: string
          nome_arquivo: string
          parecer_cod: string
          pdf_path: string
          updated_at?: string | null
        }
        Update: {
          categoria?: string
          created_at?: string | null
          deleted_at?: string | null
          id?: string
          marca?: string
          nome_arquivo?: string
          parecer_cod?: string
          pdf_path?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parecer_anexos_parecer_cod_fkey"
            columns: ["parecer_cod"]
            isOneToOne: false
            referencedRelation: "pareceres"
            referencedColumns: ["cod"]
          },
        ]
      }
      pareceres: {
        Row: {
          cat: string
          cod: string
          created_at: string | null
          data_parecer_date: string | null
          deleted_at: string | null
          fornecedor_padrao_id: number | null
          nome: string
          observacao: string
          owner_id: string | null
          padrao: string[]
          parecer: string
          pdf_data_url: string | null
          pdf_path: string | null
          permitidas: string[]
          proibidas: string[]
          requisito_tecnico: string
          responsavel: string
          restritas: string[]
          updated_at: string | null
        }
        Insert: {
          cat?: string
          cod: string
          created_at?: string | null
          data_parecer_date?: string | null
          deleted_at?: string | null
          fornecedor_padrao_id?: number | null
          nome?: string
          observacao?: string
          owner_id?: string | null
          padrao?: string[]
          parecer?: string
          pdf_data_url?: string | null
          pdf_path?: string | null
          permitidas?: string[]
          proibidas?: string[]
          requisito_tecnico?: string
          responsavel?: string
          restritas?: string[]
          updated_at?: string | null
        }
        Update: {
          cat?: string
          cod?: string
          created_at?: string | null
          data_parecer_date?: string | null
          deleted_at?: string | null
          fornecedor_padrao_id?: number | null
          nome?: string
          observacao?: string
          owner_id?: string | null
          padrao?: string[]
          parecer?: string
          pdf_data_url?: string | null
          pdf_path?: string | null
          permitidas?: string[]
          proibidas?: string[]
          requisito_tecnico?: string
          responsavel?: string
          restritas?: string[]
          updated_at?: string | null
        }
        Relationships: []
      }
      permissoes_modulo: {
        Row: {
          created_at: string | null
          id: string
          modulo: string
          pode_editar: boolean
          pode_ver: boolean
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          modulo: string
          pode_editar?: boolean
          pode_ver?: boolean
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          modulo?: string
          pode_editar?: boolean
          pode_ver?: boolean
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string | null
          email: string
          id: string
          nome: string | null
          role: string
          suspensa: boolean
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          id: string
          nome?: string | null
          role?: string
          suspensa?: boolean
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          nome?: string | null
          role?: string
          suspensa?: boolean
          updated_at?: string | null
        }
        Relationships: []
      }
      sols: {
        Row: {
          created_at: string | null
          data_date: string | null
          deleted_at: string | null
          hospital_id: string | null
          id: number
          motivo: string | null
          owner_id: string | null
          produto: string | null
          qtd: number | null
          sit: string | null
          solicitante: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          data_date?: string | null
          deleted_at?: string | null
          hospital_id?: string | null
          id: number
          motivo?: string | null
          owner_id?: string | null
          produto?: string | null
          qtd?: number | null
          sit?: string | null
          solicitante?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          data_date?: string | null
          deleted_at?: string | null
          hospital_id?: string | null
          id?: number
          motivo?: string | null
          owner_id?: string | null
          produto?: string | null
          qtd?: number | null
          sit?: string | null
          solicitante?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      tabela_sus_cargas: {
        Row: {
          alterados: number
          competencia: string
          created_at: string
          novos: number
          removidos: number
          user_id: string | null
        }
        Insert: {
          alterados?: number
          competencia: string
          created_at?: string
          novos?: number
          removidos?: number
          user_id?: string | null
        }
        Update: {
          alterados?: number
          competencia?: string
          created_at?: string
          novos?: number
          removidos?: number
          user_id?: string | null
        }
        Relationships: []
      }
      tabela_sus_cirurgias: {
        Row: {
          area: string
          codigo: string
          habilitacoes: string[]
          nome: string
          tipo: string
        }
        Insert: {
          area?: string
          codigo: string
          habilitacoes?: string[]
          nome: string
          tipo: string
        }
        Update: {
          area?: string
          codigo?: string
          habilitacoes?: string[]
          nome?: string
          tipo?: string
        }
        Relationships: []
      }
      tabela_sus_compatibilidades: {
        Row: {
          atendimento: string
          cirurgia: string
          obrigatorio: boolean
          opme: string
          quantidade: number | null
        }
        Insert: {
          atendimento?: string
          cirurgia: string
          obrigatorio?: boolean
          opme: string
          quantidade?: number | null
        }
        Update: {
          atendimento?: string
          cirurgia?: string
          obrigatorio?: boolean
          opme?: string
          quantidade?: number | null
        }
        Relationships: []
      }
      tabela_sus_excludentes: {
        Row: {
          item_a: string
          item_b: string
        }
        Insert: {
          item_a: string
          item_b: string
        }
        Update: {
          item_a?: string
          item_b?: string
        }
        Relationships: []
      }
      tabela_sus_historico: {
        Row: {
          codigo: string
          competencia: string
          conferir: boolean
          valor_sa: number
          valor_sh: number
        }
        Insert: {
          codigo: string
          competencia: string
          conferir?: boolean
          valor_sa: number
          valor_sh: number
        }
        Update: {
          codigo?: string
          competencia?: string
          conferir?: boolean
          valor_sa?: number
          valor_sh?: number
        }
        Relationships: []
      }
      tabela_sus_nomes: {
        Row: {
          codigo: string
          nome: string
          tipo: string
        }
        Insert: {
          codigo: string
          nome: string
          tipo: string
        }
        Update: {
          codigo?: string
          nome?: string
          tipo?: string
        }
        Relationships: []
      }
      tabela_sus_opme: {
        Row: {
          alterado_em: string | null
          cbos: string[]
          cids: string[]
          codigo: string
          descricao: string
          detalhe_em: string | null
          exigencias: string[]
          financiamento: string
          habilitacoes: string[]
          idade_max: number | null
          idade_min: number | null
          modalidades: string[]
          nome: string
          qtd_maxima: number | null
          registros: string[]
          removido_em: string | null
          valor: number
          valor_anterior: number | null
          valor_sa: number
          valor_sh: number
        }
        Insert: {
          alterado_em?: string | null
          cbos?: string[]
          cids?: string[]
          codigo: string
          descricao?: string
          detalhe_em?: string | null
          exigencias?: string[]
          financiamento?: string
          habilitacoes?: string[]
          idade_max?: number | null
          idade_min?: number | null
          modalidades?: string[]
          nome: string
          qtd_maxima?: number | null
          registros?: string[]
          removido_em?: string | null
          valor: number
          valor_anterior?: number | null
          valor_sa: number
          valor_sh: number
        }
        Update: {
          alterado_em?: string | null
          cbos?: string[]
          cids?: string[]
          codigo?: string
          descricao?: string
          detalhe_em?: string | null
          exigencias?: string[]
          financiamento?: string
          habilitacoes?: string[]
          idade_max?: number | null
          idade_min?: number | null
          modalidades?: string[]
          nome?: string
          qtd_maxima?: number | null
          registros?: string[]
          removido_em?: string | null
          valor?: number
          valor_anterior?: number | null
          valor_sa?: number
          valor_sh?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_listar_contas: {
        Args: never
        Returns: {
          bloqueada_ate: string | null
          email_confirmado: boolean
          id: string
          ultimo_acesso: string | null
        }[]
      }
      aplicar_tabela_sus: {
        Args: { p_alterados: Json; p_competencia: string; p_novos: Json; p_removidos: Json }
        Returns: undefined
      }
      assumir_parecer_excluido: {
        Args: { p_cod: string }
        Returns: boolean
      }
      consulta_pareceres: {
        Args: { p_token: string }
        Returns: Json
      }
      gravar_entradas_oc: {
        Args: { p_entradas: Json }
        Returns: number
      }
      registrar_acao_admin: {
        Args: { p_acao: string; p_alvo_email: string; p_alvo_id: string; p_detalhe: string }
        Returns: undefined
      }
      transferir_registros: { Args: { p_de: string; p_para: string }; Returns: number }
      salvar_contrato_completo: {
        Args: {
          p_comodatos?: Json
          p_comodatos_removidos?: string[]
          p_contrato: Json
          p_produtos?: Json
          p_produtos_removidos?: string[]
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
