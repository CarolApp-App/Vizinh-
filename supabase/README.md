# Supabase Migrations — Vizinhô

Estes arquivos criam todo o banco de dados PostgreSQL + PostGIS, Storage de fotografias e regras de segurança (RLS) do **Vizinhô**.

## Ordem das migrations

1. `migrations/20261230000001_extensions_and_schema.sql` — ativa `pgcrypto` e `postgis`, cria enums, tabelas (`profiles`, `pets`, `alerts`, `alert_photos`, `alert_votes`, `neighbor_groups`, `chat_messages`), índices espaciais `GIST`, expiração automática de **12h** (exceto Pets e Obras) e proteção contra falsificação do telefone ADM (`41987793974`).
2. `migrations/20261230000002_rls_and_area_visibility.sql` — ativa RLS em todas as tabelas garantindo que:
   - Avisos só apareçam para usuários na **mesma área** (via distância geodésica `ST_DWithin` usando o raio do perfil: `500 m`, `1 km` ou `3 km`, com fallback por bairro se sem GPS).
   - Avisos **permaneçam sempre visíveis para quem cadastrou** até serem encerrados/excluídos (mesmo após 12h ou se o autor mudar de área).
   - Somente o autor de um **Pet** possa encerrar/excluir o registro.
   - Somente o usuário autenticado com telefone verificado `41987793974` acesse o relatório completo de perfis.
3. `migrations/20261230000003_storage_photos.sql` — cria o bucket privado **`vizinho-photos`** (máx. 5 MB; `jpeg`, `png`, `webp`) com políticas RLS espelhando a mesma visibilidade por área e autor.
4. `migrations/20261230000004_rpcs_and_lifecycle.sql` — cria as funções RPC (`get_visible_alerts`, `get_visible_pets`, `vote_alert`, `resolve_alert`, `resolve_pet`, `renew_pet_alert`, `confirm_work_active`, `get_pending_checkins`, `admin_list_profiles`) e ativa Realtime nas tabelas principais.

## Como aplicar

### Via Supabase CLI
```bash
supabase link --project-ref <SEU_PROJECT_REF>
supabase db push
```

### Via SQL Editor (Dashboard do Supabase)
Execute os arquivos em ordem numérica (`001` → `002` → `003` → `004`).

## Convenção para upload e exibição de fotografias

- **Caminho no bucket `vizinho-photos`**:
  - Alertas: `{user_id}/alerts/{alert_id}/{arquivo}.jpg`
  - Pets: `{user_id}/pets/{pet_id}/{arquivo}.jpg`
- **Upload**: envie o arquivo via `supabase.storage.from('vizinho-photos').upload(path, file, { contentType: file.type })` e registre o metadado em `public.alert_photos`.
- **Exibição**: como o bucket é **privado** (para impedir que usuários fora da área acessem fotos de outros bairros), gere URLs assinadas curtas via `supabase.storage.from('vizinho-photos').createSignedUrl(path, 3600)`.
- **Exclusão ao resolver**: as RPCs `resolve_alert`, `resolve_pet` e `vote_alert(..., 'resolved')` retornam `storage_paths_to_remove` para remover os arquivos correspondentes do bucket com `supabase.storage.from('vizinho-photos').remove(paths)`.

## Variáveis de ambiente recomendadas (ao conectar o front-end)

Configure no cliente (apenas chaves públicas, nunca `service_role`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

> **Atenção:** para que o acesso ADM (`41987793974`) funcione no servidor, ative **Phone Auth** no Supabase Authentication ou atribua `app_metadata.role = "admin"` ao usuário administrador.
