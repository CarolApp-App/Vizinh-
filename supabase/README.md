# Supabase Migrations — Vizinhô

Estes arquivos configuram o banco PostgreSQL + PostGIS, autenticação por **Primeiro Nome + E-mail + Telefone**, Storage privado de fotografias e regras de segurança (RLS) do **Vizinhô**.

## Modelo de autenticação

- Ao entrar no app sem cadastro/sessão, o usuário é direcionado automaticamente para a tela de **Cadastro** informando:
  1. **Primeiro nome**
  2. **E-mail**
  3. **Telefone / WhatsApp**
  4. **Senha** (mínimo 6 caracteres, para acesso direto sem código por e-mail)
- Para o cadastro entrar direto no app sem etapa de confirmação de e-mail, desative **Confirm email** em **Authentication → Providers → Email** no painel do Supabase.
- Assim que o cadastro é concluído, o trigger `handle_new_auth_user()` e a RPC `register_or_update_profile()` criam/atualizam o registro em `public.profiles` com `first_name`, `email`, `phone` e `phone_digits`.
- Usuários já cadastrados podem escolher **Já sou cadastrado** e entrar informando e-mail e senha.

## Ordem das migrations

1. `migrations/20261230000001_extensions_and_schema.sql` — ativa `pgcrypto` e `postgis`, cria enums e tabelas (`profiles` com `first_name`/`email`/`phone`/`phone_digits`/`registered_at`, `pets`, `alerts`, `alert_photos`, `alert_votes`, `neighbor_groups`, `chat_messages`), índices espaciais `GIST`, trigger seguro `handle_new_auth_user()` e proteção contra falsificação do telefone ADM (`41987793974`) e e-mail verificado.
2. `migrations/20261230000002_rls_and_area_visibility.sql` — RLS em todas as tabelas:
   - `has_complete_profile()` exige primeiro nome, e-mail válido e telefone válido.
   - Avisos só são visíveis para usuários na **mesma área** (`ST_DWithin` / fallback por bairro) e **sempre permanecem visíveis para quem cadastrou** até serem encerrados/apagados.
   - Somente o autor de um **Pet** pode marcá-lo como resolvido/excluir.
   - Somente o ADM verificado acessa o relatório de todos os perfis.
3. `migrations/20261230000003_storage_photos.sql` — bucket privado **`vizinho-photos`** (máx. 5 MB; `jpeg`, `png`, `webp`) com políticas RLS espelhando a visibilidade por área e autor.
4. `migrations/20261230000004_rpcs_and_lifecycle.sql` — RPCs `get_my_profile`, `register_or_update_profile`, `get_visible_alerts`, `get_visible_pets`, `vote_alert`, `resolve_alert`, `resolve_pet`, `renew_pet_alert`, `confirm_work_active`, `get_pending_checkins`, `admin_list_profiles` e publicação Realtime.

## Ativando o acesso ADM no Supabase

Como o login padrão agora usa **E-mail** (sem SMS pago), para liberar o acesso exclusivo ao relatório de perfis no servidor para a conta administradora, execute uma vez no **SQL Editor** do Supabase (trocando pelo e-mail do ADM):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where lower(email) = lower('SEU_EMAIL_ADM@EXEMPLO.COM');
```

*(O telefone `41987793974` permanece reservado e bloqueado para contas não-administradoras.)*

## Como aplicar

### Via SQL Editor (Dashboard do Supabase)
Execute os arquivos em ordem numérica (`001` → `002` → `003` → `004`). As migrations são idempotentes (podem ser reexecutadas sem apagar dados).

> **Observação sobre a migration `004`:** o SQL Editor exibe um aviso de confirmação por causa dos comandos `DELETE` dentro das funções `resolve_alert`, `resolve_pet` e `vote_alert`. Eles servem apenas para apagar um aviso quando alguém o marca como resolvido — nada é apagado durante a criação das funções.

## Variáveis públicas do front-end

Configure no ambiente de build (apenas chaves públicas, nunca `service_role`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Em **Supabase → Authentication → Providers → Email**, mantenha **Email** ativado. Para enviar código numérico de 6 dígitos além do link mágico, garanta que o template **Magic Link / One-Time Password** contenha `{{ .Token }}`.
