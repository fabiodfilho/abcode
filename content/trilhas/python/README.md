# Trilha Python — Método ABCode (Currículo Declarativo)

Esta pasta contém o currículo aberto e versionado da trilha **Python** do **ABCode** (*Aprender, Construir e Compartilhar sem Barreiras*).

## Estrutura
- `glossary.json`: catálogo central de termos técnicos em Português Claro e status de sinais-termo em Libras.
- `module-validations.json`: desafios de validação rápida ("Já sei este módulo") para os Módulos 1 a 4.
- `units/`: arquivos JSON declarativos de cada unidade (`M0` a `M4` completos na Fase 1; `M5` a `M7` como blueprints da Fase 2).

## Como contribuir via Pull Request
1. Edite ou adicione um arquivo de unidade em `units/` seguindo o esquema validado por `server/database/import-python-track.js`.
2. Use frases curtas em **Português Claro (pt-BR)** e garanta que todo código-solução passe nos casos de teste definidos em `primm.modify.tests` e `make_challenge.options[].tests`.
3. Rode `npm run check` para validar o esquema, os testes e o build antes de abrir o PR.
