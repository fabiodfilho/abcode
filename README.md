# ABCode — Plataforma Inclusiva de Ensino de Programação

> *"and remind this, anybody can code :)"*

O **ABCode** é uma plataforma web full-stack gratuita, aberta e inclusiva para o ensino de programação, projetada com recursos nativos de acessibilidade para pessoas com deficiências visuais e auditivas (**VLibras**, transcrição completa por aula, audiodescrição `.mp3`, leitura em voz alta `pt-BR`, modo alto contraste, ajuste tipográfico e modo leitura para dislexia).

---

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Stack Tecnológica](#stack-tecnológica)
3. [Arquitetura e Estrutura de Pastas](#arquitetura-e-estrutura-de-pastas)
4. [Modelo de Dados (SQLite)](#modelo-de-dados-sqlite)
5. [Execução com Docker (Recomendado)](#execução-com-docker-recomendado)
6. [Execução Local (sem Docker)](#execução-local-sem-docker)
7. [Variáveis de Ambiente](#variáveis-de-ambiente)
8. [Credenciais de Teste (Seed Inicial)](#credenciais-de-teste-seed-inicial)
9. [Referência da API REST](#referência-da-api-rest)
10. [Segurança Implementada](#segurança-implementada)
11. [Testes, Qualidade e Validação](#testes-qualidade-e-validação)

---

## Funcionalidades

- **Autenticação e Sessão:** cadastro, login, logout e identificação de sessão via JWT (`HS256`) em cookie `HttpOnly` com suporte a `Authorization: Bearer`. O cabeçalho atualiza dinamicamente exibindo nome do aluno, XP acumulado, acesso ao Dashboard, Painel Admin (para administradores) e botão Sair.
- **Catálogo de Trilhas:** 6 formações completas já populadas no primeiro boot (**Java**, **HTML e CSS**, **SQL**, **Python**, **JavaScript** e **Ruby**).
- **Sala de Aula Interativa (`/aula?curso=<slug>`):**
  - Player de vídeo responsivo compatível com **YouTube**, **Vimeo** e vídeos diretos **`.mp4`/`.webm`**.
  - Conteúdo teórico + bloco de código com botão **Copiar código**.
  - **Transcrição completa** expansível/recolhível abaixo do vídeo.
  - **Audiodescrição `.mp3`** vinculada ao curso e à barra de acessibilidade.
  - Integração do intérprete oficial **VLibras** (`https://vlibras.gov.br/app`) ao lado do player sem sobrepor o código.
  - Navegação **Aula Anterior / Concluir Aula (+50 XP) / Próxima Aula**.
- **Dashboard do Aluno (`/dashboard`):** acompanhamento real de XP acumulado, aulas concluídas, trilhas iniciadas/finalizadas, barras de progresso vindas da API e atalho *Continuar de onde parou*.
- **Painel Administrativo (`/admin`):** protegido por `role === 'admin'`, permite criar, editar e excluir cursos e aulas (título, ordem, URL de vídeo, teoria, código, transcrição e áudio).
- **Trilha de Python — Método ABCode (Aprender, Construir e Compartilhar sem Barreiras):**
  - Currículo declarativo versionado no Git em `content/trilhas/python/` (Fase 1 completa: **M0–M4 / 18 unidades** + blueprints estruturados **M5–M7 / 10 unidades** + **Glossário Bilíngue** com 28 termos em Português Claro e status de sinais em Libras + validações rápidas *"Já sei este módulo"* M1–M4).
  - Execução de Python **100% client-side** via **Pyodide em Web Worker** (lazy loading + Service Worker `client/public/sw.js` para cache imutável + proteção contra laços infinitos com timeout ~3s) — zero sandbox no servidor, seguro para VPS de 2 GB de RAM.
  - **Nota sobre COOP/COEP:** `Cross-Origin-Embedder-Policy` NÃO é aplicado globalmente em `abcode.live` para não quebrar iframes do YouTube nem o widget VLibras. Veja [Caddyfile.example](Caddyfile.example) para o caminho futuro opcional em subdomínio isolado (`sandbox.abcode.live` com `COEP: credentialless`).
  - **Editor CodeMirror 6 acessível:** 3 paletas auditadas para daltonismo (`Claro Editorial`, `Escuro Confortável`, `Alto Contraste AAA`), escape de Tab (`Esc` + `Tab` / `Ctrl+M` — WCAG 2.1.2), anúncio `Alt+1` de linha/indentação/bloco pai em `aria-live="assertive"`, earcons opt-in de indentação (desligados por padrão — WCAG 1.4.2) e tradutor pedagógico das **20 exceções Python** para Português Claro com Cartão de Apoio após 3 erros consecutivos.
  - **Problemas de Parsons 100% acessíveis (WCAG 2.5.7):** zero drag-and-drop obrigatório — botões de teclado/mouse para ordenar, indentar (`+4`/`-4`) e diagnosticar distratores.
  - **Acesso sem fricção + Privacidade:** M0 e U1.1 executáveis sem cadastro (com migração automática do `localStorage` ao criar conta); preferências de acessibilidade mantidas localmente sem detecção de leitor de tela (LGPD / W3C TAG § 2.7 / ECA Digital); gamificação 100% não punitiva (Mapa linear de 6 Competências, Meta Semanal editável, banner *"Voltar sem Culpa"* e Portfólio Vivo).
- **Barra de Acessibilidade Global (WCAG 2.2 AA / ABNT NBR 17225:2025):** 3 temas (`Claro Editorial`, `Escuro Confortável`, `Alto Contraste AAA`), **Modo Leitura Estruturada** (espaçamento WCAG 1.4.12, régua de linha opcional e OpenDyslexic opcional), escala `A+`/`A-` sem erro de `99%`, VLibras posicionado com segurança, leitura em voz alta `pt-BR` com pré-processador de operadores Python e velocidade ajustável, e link fixo *"Reportar barreira de acessibilidade"* no rodapé de todas as páginas.

---

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Backend** | Node.js 20+, Express 5, SQLite (`better-sqlite3` com fallback automático para `node:sqlite` no Node 22+), `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `dotenv` |
| **Frontend** | Vite 8 (Multi-Page App), Tailwind CSS v4 (`@tailwindcss/vite`), ES Modules vanilla, HTML Partials em build-time, Canvas 2D (Dot-Matrix Hands Hero) |
| **Acessibilidade** | VLibras oficial (`vlibras.gov.br/app`), Web Speech API (`pt-BR`), audiodescrição `.mp3`, alto contraste, modo dislexia |
| **Qualidade** | Vitest 5 (`jsdom` + `node`), ESLint 10 (flat config), Prettier 3, EditorConfig |
| **Deploy** | Docker (multi-stage `node:20-alpine` com usuário não-root `node`) e Docker Compose |

---

## Arquitetura e Estrutura de Pastas

```text
abcode/
├── client/                         # Frontend completo (root do Vite MPA)
│   ├── src/                        # Código-fonte modular (compilado pelo Vite)
│   │   ├── config/                 # Constantes e chaves de storage
│   │   ├── data/                   # Metadados estáticos das páginas de apresentação de trilhas
│   │   ├── features/               # Módulos funcionais (acessibilidade, auth-form, header-auth, vlibras, dot-matrix-hands, footer, feedback)
│   │   ├── pages/                  # Entrypoints por página (home, classroom, dashboard, admin, auth, course, feedback, common)
│   │   ├── partials/               # Partials HTML reutilizáveis (head, header, footer, accessibility-bar, auth-form, contact-forms, course-*)
│   │   ├── services/               # Cliente HTTP da API (api.js) e utilitários de storage
│   │   └── styles/
│   │       └── main.css            # Tailwind CSS v4, tokens @theme, gradientes mesh e variantes
│   ├── public/                     # Ativos públicos servidos na raiz (/images, /audio)
│   ├── pags_cursos/                # Rotas HTML de apresentação de cursos, vídeos e contato
│   ├── index.html                  # Redireciona para /home.html
│   ├── home.html                   # Página inicial (Hero Dot-Matrix + Catálogo + Ecossistema)
│   ├── aula.html                   # Sala de Aula (/aula?curso=<slug>)
│   ├── dashboard.html              # Dashboard do Aluno (/dashboard)
│   ├── admin.html                  # Painel Administrativo (/admin)
│   ├── how-it-works.html           # Página Como Funciona + Fale Conosco
│   ├── login.html / cadastrar.html # Autenticação
│   └── notification-pag.html       # Confirmação de formulário
│
├── server/                         # Backend Node.js + Express + SQLite
│   ├── config/
│   │   └── env.js                  # Carregamento e validação estrita de variáveis de ambiente
│   ├── database/
│   │   ├── connection.js           # Conexão SQLite (WAL + FK) e migrações idempotentes
│   │   └── seed.js                 # Seed idempotente (usuários demo, 6 cursos e 12 aulas)
│   ├── middleware/
│   │   ├── auth.js                 # Extração/verificação JWT (cookie HttpOnly + Bearer) e RBAC
│   │   ├── rate-limit.js           # Sliding-window rate limiter por IP com teto de memória
│   │   ├── security.js             # Security headers HTTP (CSP, HSTS, etc.), no-store e CSRF guard
│   │   └── validate.js             # Allowlists de temas/níveis, validação de URLs seguras e limites
│   ├── routes/
│   │   ├── auth.js                 # /api/auth/*
│   │   ├── users.js                # /api/users/*
│   │   ├── courses.js              # /api/courses/*
│   │   ├── lessons.js              # /api/lessons/*
│   │   └── progress.js             # /api/progress/*
│   ├── app.js                      # Factory do Express (API + rotas limpas + arquivos dist/)
│   └── index.js                    # Bootstrap do servidor HTTP e graceful shutdown
│
├── tools/vite/                     # Plugins Vite (html-includes e descoberta de páginas)
├── tests/                          # Suíte automatizada Vitest
│   ├── server/                     # Testes de integração da API, migrações e suíte de segurança
│   ├── services/                   # Testes de storage, progresso e feedback
│   ├── features/                   # Testes de acessibilidade, cursos e motor dot-matrix
│   └── tools/                      # Testes dos plugins de build
│
├── Dockerfile                      # Multi-stage build seguro (USER node + HEALTHCHECK)
├── docker-compose.yml              # Serviço abcode endurecido (no-new-privileges, cap_drop ALL)
├── vite.config.js                  # Configuração Vite (root: client/, outDir: dist/)
├── vitest.config.js                # Configuração Vitest
├── eslint.config.js                # Regras ESLint flat config
└── .env.example                    # Modelo documentado de variáveis de ambiente
```

---

## Modelo de Dados (SQLite)

As tabelas são criadas automaticamente na inicialização (`server/database/connection.js`) com `PRAGMA journal_mode = WAL` e `PRAGMA foreign_keys = ON`:

- **`users`**: `id`, `name`, `email` *(UNIQUE NOCASE)*, `password_hash`, `role` *(`student` | `admin`)*, `xp`, `created_at`
- **`courses`**: `id`, `slug` *(UNIQUE NOCASE)*, `title`, `description`, `level`, `theme_color`, `audio_url`, `created_at`
- **`lessons`**: `id`, `course_id` *(FK → `courses.id` ON DELETE CASCADE)*, `title`, `lesson_order`, `video_url`, `content`, `code_example`, `transcript`, `audio_url`, `created_at`
- **`user_progress`**: `id`, `user_id` *(FK → `users.id` ON DELETE CASCADE)*, `lesson_id` *(FK → `lessons.id` ON DELETE CASCADE)*, `completed_at`, `UNIQUE(user_id, lesson_id)`

---

## Execução com Docker (Recomendado)

1. Crie o arquivo `.env` a partir do modelo e defina uma chave `JWT_SECRET` forte (32+ caracteres):
   ```bash
   cp .env.example .env
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Cole o valor gerado em `JWT_SECRET` dentro do `.env`.

2. Suba a aplicação completa (build do frontend + servidor Express + SQLite persistido em volume):
   ```bash
   docker compose up --build
   ```

3. Acesse **http://localhost:3000**.
   - O banco de dados é salvo em `/app/data/abcode.db` no volume Docker `abcode_data`.
   - O healthcheck do container valida automaticamente `GET /api/health`.

### Portainer (Stack via Git)

Se a Stack foi criada a partir do Git, não dependa de um `.env` local que não está no repositório. No Portainer, cadastre `JWT_SECRET` nas variáveis de ambiente da Stack com uma chave aleatória gerada localmente:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Mantenha a chave somente nas variáveis da Stack do Portainer, nunca no Git. Após atualizar o repositório com o `docker-compose.yml`, faça o redeploy da Stack para aplicar a variável.

---

## Execução Local (sem Docker)

**Pré-requisitos:** Node.js `>= 20.19.0` e npm.

### Modo Produção Local (API + Frontend na porta `3000`)
```bash
npm install
npm run build
npm start
```
Acesse **http://localhost:3000**.

### Modo Desenvolvimento (HMR no Vite + Proxy para `/api`)
```bash
# Terminal 1 — Servidor da API + SQLite (porta 3000)
npm run server

# Terminal 2 — Vite Dev Server com HMR (porta 5173 com proxy /api -> :3000)
npm run dev
```

---

## Variáveis de Ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP do servidor Express |
| `NODE_ENV` | `development` | Ambiente (`development`, `production`, `test`) |
| `JWT_SECRET` | *(obrigatório em prod)* | Chave secreta com 32+ caracteres para assinatura HS256 do JWT |
| `JWT_EXPIRES_IN` | `7d` | Validade do token de sessão |
| `COOKIE_SECURE` | `false` | Defina `true` atrás de HTTPS/reverse proxy TLS |
| `DB_PATH` | `/app/data/abcode.db` *(Linux)* / `./data/abcode.db` *(Windows)* | Caminho do arquivo SQLite |
| `ADMIN_INITIAL_PASSWORD` | `Admin@123` | Senha inicial do administrador criada no seed |
| `DEMO_INITIAL_PASSWORD` | `Aluno@123` | Senha inicial do aluno demonstração criada no seed |
| `VITE_FORMSUBMIT_ACTION` | `https://formsubmit.co/...` | Destino dos formulários Fale Conosco |

---

## Credenciais de Teste (Seed Inicial)

| Perfil | E-mail | Senha | Acesso |
| --- | --- | --- | --- |
| **Administrador** | `admin@abcode.com.br` | `Admin@123` | Dashboard + Painel de Gestão completo (`/admin`) |
| **Professor** | `professor@abcode.com.br` | `Prof@123` | Dashboard + Gestão dos seus cursos e aulas (`/admin`) |
| **Aluno Demonstração** | `aluno@abcode.com.br` | `Aluno@123` | Sala de Aula + Dashboard (`/dashboard`) |

---

## Referência da API REST

| Método | Endpoint | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Público | Verifica status da API e conexão com o SQLite |
| `POST` | `/api/auth/register` | Público | Cria conta de aluno, gera JWT e define cookie `HttpOnly` |
| `POST` | `/api/auth/login` | Público | Autentica usuário com `bcryptjs` e define cookie `HttpOnly` |
| `POST` | `/api/auth/logout` | Público | Encerra sessão limpando o cookie |
| `GET` | `/api/auth/me` | Autenticado | Retorna os dados do usuário logado |
| `GET` | `/api/users` | Admin | Lista usuários com filtro por perfil (`?role=`) e busca (`?q=`) |
| `POST` | `/api/users` | Admin | Cadastra novo administrador, professor ou aluno |
| `PATCH` | `/api/users/:id` | Admin | Edita dados, perfil (`role`), senha e status (`is_active`) |
| `DELETE` | `/api/users/:id` | Admin | Remove usuário (bloqueia autoexclusão) |
| `GET` | `/api/courses` | Público / Staff | Lista cursos publicados (ou todos/próprios com `?includeHidden=true` para staff) |
| `GET` | `/api/courses/:slug` | Público / Auth | Detalhes do curso, professor responsável, aulas, links complementares e progresso |
| `POST` | `/api/courses` | Admin / Prof. | Cria novo curso (com visibilidade e professor responsável) |
| `PUT` | `/api/courses/:id` | Admin / Prof. | Atualiza dados de um curso (professor apenas nos próprios cursos) |
| `PATCH` | `/api/courses/:id/visibility` | Admin / Prof. | Alterna visibilidade do curso entre Publicado e Oculto |
| `DELETE` | `/api/courses/:id` | Admin / Prof. | Remove um curso e suas aulas em cascata |
| `GET` | `/api/lessons` | Público | Lista aulas (aceita filtros `?courseId=` ou `?slug=`) |
| `GET` | `/api/lessons/:id` | Público | Retorna uma aula específica |
| `POST` | `/api/lessons` | Admin | Cadastra nova aula |
| `PUT` | `/api/lessons/:id` | Admin | Atualiza aula existente |
| `DELETE` | `/api/lessons/:id` | Admin | Remove aula |
| `GET` | `/api/progress` | Autenticado | Resumo de XP, aulas concluídas e progresso por curso |
| `POST` | `/api/progress/:lessonId` | Autenticado | Marca aula como concluída e credita `+50 XP` (idempotente) |

---

## Segurança Implementada

- **Validação estrita de `JWT_SECRET` em produção:** a aplicação recusa iniciar em `NODE_ENV=production` se `JWT_SECRET` estiver ausente, fraca (`< 32` caracteres) ou igual a um placeholder conhecido.
- **Autenticação resistente:** senhas criptografadas com `bcryptjs` (10 rounds), comparação com hash fictício quando o e-mail não existe (mitigação de enumeração por tempo), JWT assinado explicitamente com `HS256` em cookie `HttpOnly` + `SameSite=Lax`.
- **Rate Limiting:** limite por IP em `/api/auth/login` e `/api/auth/register` (15 tentativas / 15 min) e limite global em `/api/*` (240 req/min), retornando `429 Too Many Requests` com cabeçalho `Retry-After`.
- **Proteção CSRF e Cabeçalhos HTTP:** validação de `Origin` em requisições mutáveis baseadas em cookie, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` em HTTPS, `Cache-Control: no-store` em `/api/auth/*` e `/api/progress/*`, e remoção de `X-Powered-By`.
- **Prevenção de XSS e Injeção de Esquemas:** renderização do frontend via DOM seguro (`createElement` / `textContent`, sem `innerHTML`), CSP configurada em `head.html`, allowlist estrita de `theme_color` e `level`, validação de URLs de vídeo/áudio permitindo apenas `https://` ou `/audio/...` e `/videos/...` (bloqueia `javascript:`, `data:`, `http:` e path traversal `..`).
- **Queries Parametrizadas:** 100% das consultas SQL utilizam prepared statements com parâmetros posicionais (`?`), eliminando risco de SQL Injection.
- **Container Seguro:** `Dockerfile` multi-stage executando o runtime como usuário não-root (`USER node`).

---

## Testes, Qualidade e Validação

### Scripts de Verificação
```bash
npm run lint          # ESLint 10 em frontend, backend, tools e testes
npm run test          # Vitest 5 (testes unitários, API REST e segurança)
npm run build         # Build de produção Vite + Tailwind CSS v4
npm run check         # Executa lint + test + build em sequência
npm run format:check  # Verifica formatação com Prettier
```

### Roteiro Rápido de Validação Manual
1. **Cadastro / Login:** acesse `/cadastrar.html` ou entre com `aluno@abcode.com.br` / `Aluno@123` em `/login.html`.
2. **Sala de Aula:** clique em qualquer card de curso na Home (`/aula?curso=python`), teste o player, expanda a **Transcrição completa**, clique em **Copiar código**, ative o **VLibras** e clique em **Concluir Aula (+50 XP)**.
3. **Dashboard:** abra `/dashboard` para conferir o XP atualizado, a barra de progresso real e o atalho *Continuar de onde parou*.
4. **Painel Admin:** saia, entre com `admin@abcode.com.br` / `Admin@123`, acesse `/admin`, cadastre uma nova aula ou curso e valide a exibição imediata em `/aula?curso=<slug>`.
5. **Acessibilidade:** teste `A+`, `A-`, alto contraste, dislexia (`Aa`), `VL` (VLibras) e leitura em voz alta na barra lateral esquerda e recarregue a página para confirmar a persistência.
