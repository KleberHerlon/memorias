# Memórias

Um acervo digital herdável de memórias reais, histórias de vida e vivências
cotidianas. Registra o "ser humano por trás da vida" — sem likes, sem
seguidores, sem feed algorítmico.

## Stack (custo zero)

- **Frontend:** React + TypeScript + Vite + Tailwind CSS
- **Backend / Banco / Auth:** Supabase (PostgreSQL + Supabase Auth + RLS)
- **Convites:** WhatsApp via link `wa.me`, e-mail via `mailto:` (ou link copiável)
- **Hospedagem:** Vercel / Cloudflare Pages / GitHub Pages

## Regras principais

- **Congelamento (30 dias):** o texto original fica editável por 30 dias após a
  publicação; depois é imutável (bloqueado na UI e via trigger/RLS no Supabase).
  Novas versões entram como **Notas de Atualização** (camadas).
- **Citação e aprovação (14 dias):** cada pessoa citada recebe um convite para
  `Aprovar`, `Recusar` ou `Solicitar Ajuste`. Sem resposta, o nome é substituído
  pela versão anônima após 14 dias.
- **Visibilidade:** `public`, `family_cited` e `legacy_vault` (cofre de legado).
- **Herdeiros de confiança:** guardiões que acessam os relatos de Família e, ao
  "Passar o bastão", o Cofre de legado.

## Como rodar

1. Crie um projeto no [Supabase](https://supabase.com) (gratuito).
2. No SQL Editor, execute o conteúdo de [`supabase/schema.sql`](supabase/schema.sql).
3. Configure as variáveis de ambiente:

```bash
cp .env.example .env
```

Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (Settings → API).

4. Instale e rode:

```bash
npm install
npm run dev
```

## Deploy

```bash
npm run build
```

O `dist/` pode ser publicado no Vercel, Cloudflare Pages ou GitHub Pages
(configurando um SPA redirect). No Supabase, ajuste a *Site URL* em
Authentication → URL Configuration para o domínio final.

## Estrutura

```
src/
  components/        Layout e primitivos de UI
  context/           Sessão/auth
  lib/               supabase, tipos, constantes, datas, compartilhamento
  pages/             Feed, Leitura, Criar/Editar, Convite, Perfil
supabase/
  schema.sql         Tabelas, RLS, trigger de congelamento, view e RPCs
```

## Roadmap (pós-MVP)

- Job agendado para liberar o Cofre após 12 meses de inatividade com confirmação
  do herdeiro.
- Integração opcional com Resend para envio automático de e-mail de convite.
- Anexos (fotos) e áudio nos relatos.
