# ABCode

Plataforma web educacional gratuita, aberta e inclusiva para o ensino de programação, com recursos nativos de acessibilidade para pessoas com deficiências visuais e auditivas.

## Stack Tecnológica

- **Build e Dev Server:** [Vite 8](https://vite.dev/) (Multi-Page Application preservando todas as rotas HTML originais)
- **Estilização:** [Tailwind CSS v4](https://tailwindcss.com/) via `@tailwindcss/vite` com design tokens em `@theme` e variante customizada `light:` para modo claro/alto contraste
- **JavaScript:** ES Modules (`type: "module"`), arquitetura modular por camadas (`config`, `data`, `services`, `features`, `pages`)
- **Qualidade e Testes:** [Vitest 5](https://vitest.dev/) + `jsdom`, [ESLint 10](https://eslint.org/) (flat config) e [Prettier 3](https://prettier.io/)

## Estrutura do Projeto

```text
.
├── public/                 # Ativos estáticos servidos na raiz (/images, /audio)
├── src/
│   ├── config/             # Constantes, chaves de storage e regras de validação
│   ├── data/               # Catálogo único de cursos (fonte única de verdade)
│   ├── features/           # Controladores de UI (acessibilidade, auth, cursos, feedback, rodapé)
│   ├── pages/              # Entrypoints finos por tipo de página (common, auth, course, feedback)
│   ├── partials/           # Fragmentos HTML reutilizáveis resolvidos em build-time
│   └── styles/             # Folha de estilos única com Tailwind CSS v4 e tokens
├── tools/vite/             # Plugins/utilitários de build (html-includes e descoberta de páginas)
├── tests/                  # Testes unitários e de integração (services, features, build tools)
├── pags_cursos/            # Rotas de cursos, vídeos, feedback e contato
├── home.html               # Página inicial (index.html redireciona para /home.html)
├── how-it-works.html       # Página "Como Funciona" + formulários Fale Conosco
├── login.html              # Tela de login
├── cadastrar.html          # Tela de cadastro
└── notification-pag.html   # Confirmação de envio de formulário
```

## Como Executar

**Pré-requisitos:** Node.js `>= 20.19.0` e npm.

```bash
# Instalar dependências
npm install

# Servidor de desenvolvimento (abre /home.html)
npm run dev

# Executar lint, testes e build de produção
npm run check

# Visualizar build de produção localmente
npm run preview
```

### Scripts Disponíveis

| Script | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite com HMR |
| `npm run build` | Gera o bundle otimizado de produção em `dist/` |
| `npm run preview` | Serve a pasta `dist/` localmente |
| `npm run test` | Executa a suíte de testes Vitest |
| `npm run test:watch` | Executa testes em modo watch |
| `npm run lint` | Analisa o código JavaScript com ESLint |
| `npm run format` | Formata o código com Prettier |
| `npm run format:check` | Verifica a formatação sem alterar arquivos |
| `npm run check` | Executa `lint`, `test` e `build` em sequência |

## Variáveis de Ambiente

Definidas em `.env` (apenas variáveis públicas com prefixo `VITE_`; para sobrescrever localmente, crie `.env.local`):

- `VITE_FORMSUBMIT_ACTION`: URL de destino dos formulários **Dúvidas** e **Contato** (FormSubmit). Recomenda-se utilizar o alias anônimo gerado pelo FormSubmit após a ativação para não expor o e-mail diretamente no HTML público.

## Segurança e Acessibilidade

- **Autenticação client-side:** senhas são processadas com salt aleatório + SHA-256 via Web Crypto API (`crypto.subtle`) antes da persistência no `localStorage`, com migração automática de registros legados em texto puro. A opção "Lembrar" alterna entre `localStorage` e `sessionStorage`.
- **Proteção contra XSS:** a renderização dinâmica das páginas de cursos usa exclusivamente APIs do DOM (`createElement`, `textContent`), sem `innerHTML`.
- **Content Security Policy (CSP):** configurada via `<meta http-equiv="Content-Security-Policy">` no partial `src/partials/head.html`.
- **Barra de acessibilidade:** ajuste de tamanho de fonte com limites mínimo/máximo, alternância de modo claro/alto contraste persistida e leitor de tela via Web Speech API (`pt-BR`).
