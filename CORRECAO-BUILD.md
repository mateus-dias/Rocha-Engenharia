# Correção do build — versão 2.0.1

O log anexado indica módulos que não foram encontrados no repositório compilado pela Netlify. Os cinco arquivos existem no ZIP anterior; os demais erros de tipagem são decorrentes desses imports ausentes. O log não permite distinguir upload incompleto de divergência de nomes no repositório.

Nesta versão os cinco módulos receberam nomes novos e inequívocos, com todos os imports atualizados. A verificação scripts/check-source.mjs detecta imports locais quebrados antes da compilação. O modo strict do TypeScript foi mantido.

## Atualizar o repositório

Extraia o ZIP. Envie TODO o conteúdo da pasta extraída para a raiz do repositório, onde deve ficar netlify.toml. Inclua src, public e scripts, além de package.json, package-lock.json, tsconfig.json, vite.config.ts e index.html. Não envie apenas dist nem mantenha o projeto dentro de uma subpasta extra.

Confira os novos arquivos:

- src/app-context.tsx
- src/pages/work-schedule.tsx
- src/components/chart-panel.tsx
- src/components/dialog-window.tsx
- src/components/ui-elements.tsx
- scripts/check-source.mjs

Na Netlify, mantenha npm run build e diretório de publicação dist. Para upload manual, publique o conteúdo de dist. Não é necessário alterar banco de dados.

## Validação desta correção

Instalação limpa com npm ci e npm run build concluídas em Linux com TypeScript strict. Os 49 testes automatizados passaram com a planilha original. O build distribuído foi recompilado a partir deste código.
