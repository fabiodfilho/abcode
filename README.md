# ABCode

Plataforma web educacional gratuita, aberta e inclusiva para o ensino de programação, com recursos nativos de acessibilidade e identidade visual editorial luminosa (Kindred × Dafi).

## Stack Tecnológica

- **Build e Dev Server:** [Vite 8](https://vite.dev/) (Multi-Page Application preservando todas as rotas HTML originais)
- **Estilização:** [Tailwind CSS v4](https://tailwindcss.com/) via `@tailwindcss/vite`, design tokens em `@theme`, gradientes mesh orgânicos por trilha, auras pastéis e modo alto contraste (`contrast:`)
- **JavaScript:** ES Modules (`type: "module"`), arquitetura modular por camadas (`config`, `data`, `services`, `features`, `pages`), incluindo hero interativo **Dot-Matrix Hands** em `<canvas>`
- **Qualidade e Testes:** [Vitest 5](https://vitest.dev/) + `jsdom`, [ESLint 10](https://eslint.org/) (flat config) e [Prettier 3](https://prettier.io/)

## Como Executar

**Pré-requisitos:** Node.js `>= 20.19.0` e npm.

```bash
npm install
npm run dev       # Servidor de desenvolvimento (abre /home.html)
npm run check     # Executa lint, testes e build de produção
npm run preview   # Visualiza dist/ localmente
```
