# Rocha Engenharia — protótipo funcional

Demonstração comercial de gestão de obras, construída em React, TypeScript e Vite. Funciona com IndexedDB, sem servidor de dados, sem Supabase e sem chaves externas.

## Abrir e apresentar

A pasta **dist** já contém a versão compilada. Não abra o index.html por duplo clique: módulos, rotas e PWA precisam de HTTP (localhost) ou HTTPS.

### Acesso demonstrativo

- E-mail: **admin@rochaengenharia.demo**
- Senha: **Rocha@2026**

Use “Preencher acesso demonstrativo” e depois “Entrar no sistema”. O seletor “Testar perfil” permite alternar entre Administrador, Gestor, Engenheiro, Financeiro, Compras, Cliente e Visualizador. A senha inicial dos perfis demonstrativos é a mesma. Usuários cadastrados usam a senha definida no formulário.

**Isso não é autenticação segura.** Todos os perfis podem ser trocados na apresentação. Não use dados pessoais, financeiros reais ou senhas de produção.

## Executar o código

Recomendado: Node.js 22.17+ ou 24, com npm.

```bash
npm ci
npm run dev
```

O terminal informa o endereço local. Caso seu ambiente restrinja interfaces de rede, use `npm run dev -- --host 127.0.0.1`.

```bash
npm run lint
npm run test
npm run build
npm run preview
```

- `lint`: checagem estática de tipos TypeScript, sem regras ESLint adicionais.
- `test`: testes automatizados de regras, integridade e persistência com IndexedDB emulado.
- `build`: TypeScript, build Vite e geração do Service Worker com todos os recursos compilados.
- `preview`: servidor local da pasta dist.

O teste adicional `npm run test:ui` usa Chromium headless local. No Linux, utiliza o binário de desenvolvimento @sparticuz/chromium. Não é necessário para abrir, compilar ou publicar o aplicativo. Em outros sistemas, adapte a inicialização do Playwright para seu Chromium local.

## Publicar na Netlify

Nada foi publicado automaticamente.

**Publicação manual:** extraia o ZIP e envie **o conteúdo da pasta dist**, ou arraste a própria pasta dist, na área de publicação manual da Netlify. Não envie a pasta src ou a raiz do projeto como se fossem arquivos compilados.

**Publicação por repositório:** configure comando `npm run build` e diretório de publicação `dist`. O arquivo netlify.toml já contém essas configurações. Use Node 22. As regras `_redirects` e netlify.toml permitem atualizar e abrir rotas internas diretamente.

HTTPS é necessário para instalar o PWA fora de localhost. Não há configuração de banco, variáveis secretas, e-mail ou API.

## Roteiro de apresentação

1. Entre como administrador e observe as quatro obras fictícias com situações diferentes.
2. Filtre uma obra no topo ou abra seu cartão.
3. Em Serviços, consulte “Fundação — exemplo do Carlos”: contratado R$ 1.000,00, medido R$ 200,00, recebido R$ 150,00, não medido R$ 800,00 e medido não recebido R$ 50,00.
4. Crie uma medição aprovada ou use “Receber” em uma medição existente. Uma entrada pode ter valor parcialmente quitado. O valor total de recebimentos vinculados não pode exceder o medido.
5. Em Financeiro, edite a entrada para atualizar a quitação e a data. Faturamentos têm sua própria tela, acessível pelo Financeiro.
6. No Cronograma, alterne Gantt e Simplificado; edite datas e andamento. Escalas Dia, Semana e Mês possuem janelas navegáveis.
7. Cadastre uma compra e confira a despesa gerada no Financeiro. Edite o pagamento pela despesa; altere o total pela compra.
8. Abra Relatórios, escolha o tipo, filtre o período e exporte CSV ou use Imprimir / Salvar PDF.
9. Teste o perfil Visualizador e o perfil Cliente, que possui somente a obra atribuída.
10. Em Configurações, exporte backup JSON antes de restaurar exemplos ou começar uma demonstração vazia.

## Persistência e backup

O IndexedDB é específico por navegador, perfil, domínio e dispositivo. Mudar o domínio cria outro armazenamento. Limpar os dados do navegador remove os registros. Não há sincronização ou backup automático remoto.

O administrador pode exportar e importar um JSON completo e versionado. A importação valida estrutura, referências, valores e regras de negócio; solicita confirmação antes de substituir os dados. Somente administradores/configurações podem acessar o backup completo, pois ele contém os perfis demonstrativos.

## PWA e offline

O build cria dist/sw.js e pré-armazena todos os módulos, estilos e imagens locais, inclusive os módulos carregados sob demanda. Aguarde o primeiro carregamento e a instalação do cache antes de desconectar. O modo offline mantém o acesso aos dados já presentes no navegador.

Instale pelo menu do Chrome/Edge em plataformas compatíveis. No Safari do iPhone/iPad, use Compartilhar → Adicionar à Tela de Início. A disponibilidade final depende do navegador e do sistema. Não foi verificada instalação em aparelho físico.

## Arquitetura

- `src/domain`: modelos, dados fictícios, regras financeiras, cronograma e ações transacionais.
- `src/repositories`: contrato de persistência e implementação IndexedDB com Dexie; componentes não acessam o banco diretamente.
- `src/components`: formulários, modal acessível, indicadores e gráficos.
- `src/pages`: módulos e telas de acompanhamento.
- `src/context.tsx`: interface das operações para a UI.
- `src/App.tsx`: composição, navegação, sessão demonstrativa e filtros.
- `scripts/build-sw.mjs`: cache offline versionado.
- `scripts/check-ui.mjs`: verificação de interface local.

Valores monetários são armazenados em centavos inteiros. Datas de negócio usam YYYY-MM-DD e apresentação brasileira. O progresso físico é ponderado pelo valor dos serviços, explicitamente separado dos valores monetários.

## Limites e pendências

Leia **FUNCIONALIDADES.md**, **TESTES.md** e **ROADMAP-SUPABASE.md**. Este protótipo não inclui emissão fiscal, conciliação bancária, integração contábil, edição do Gantt por arraste, exportação XLSX nativa, PDF gerado em servidor, calendário de agenda, simulador de cenários ou autenticação real.

O PDF é disponibilizado pela impressão do navegador. As quitações parciais são acumuladas no campo “Valor já quitado” do lançamento, com uma data de quitação atual; não há livro de parcelas de cada pagamento parcial separado. Para preservar datas individuais, cadastre lançamentos separados. O histórico registra alterações e progresso, sem constituir auditoria inviolável.
