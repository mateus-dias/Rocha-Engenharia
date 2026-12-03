# Rocha Engenharia — Assistente e integração Supabase (v3.0)

A tela inicial passa a ser o Assistente Rocha. O dashboard permanece em `/visao-geral`. Os módulos contratuais anteriores foram preservados.

**Implantação ainda precisa de conta Supabase, migração SQL, usuários Auth e variáveis na Netlify.** Código de integração não significa banco já configurado. Leia [docs/IMPLANTACAO-SUPABASE.md](docs/IMPLANTACAO-SUPABASE.md) e a matriz [docs/CONTRATO-E-ESCOPO.md](docs/CONTRATO-E-ESCOPO.md).

## Executar e verificar

```sh
npm ci
npm run build
npm test
npm run build:demo
TEST_DIST=dist-demo node scripts/check-assistant.mjs
TEST_DIST=dist-demo node scripts/check-ui.mjs
node scripts/check-production.mjs
```

Build normal: produção, login real e backend Netlify. Build demo: dados locais simulados, sem comunicação com provedores de IA. Não configurar VITE_DEMO_MODE=true no site de produção.

**IA e voz:** motor próprio sem créditos de API para consultas e comandos estruturados. Gemini/Groq/OpenRouter opcionais, por configuração segura e cotas reais. Grok não é ativado como API gratuita. Nunca há promessa de uso generativo ilimitado. O usuário revisa transcrição e alterações. Usuários/permissões são gerenciados pela tela administrativa, não pelo modelo.

**Banco:** documento transacional com conflito de revisão, RLS e validação de acesso no servidor. Limite inicial de 4 MB por ambiente/operação, incluindo anexos; não usar para acervo ilimitado de fotografias. Evoluir armazenamento antes desse limite. Atualizar a página traz mudanças de outros dispositivos. Produção não grava offline.

## Documentação anterior do protótipo

O conteúdo abaixo é referência histórica do importador e dos relatórios. Onde mencionar dados locais ou login demonstrativo, aplica-se somente ao modo de demonstração. A implantação atual segue o guia acima.

# Atualização 2.0.1

Consulte **CORRECAO-BUILD.md** antes de atualizar o GitHub. Esta versão corrige os imports dos cinco módulos apontados no log e verifica os arquivos locais antes da compilação.

# Rocha Engenharia — protótipo funcional v2

Atualização do código enviado em 17/10/2026, com importação de orçamento de licitação, diário de obras, comparação de fornecedores e exportações em PDF, DOCX, XLSX e CSV. A aplicação continua local, sem Supabase e sem publicação automática.

## Apresentar ao cliente

1. Extraia o ZIP. A pasta **dist** já contém a versão compilada para publicação.
2. Entre com **admin@rochaengenharia.demo** e senha **Rocha@2026**, ou use o botão de preencher acesso.
3. Abra **Orçamentos Excel → Importar Excel** e selecione a planilha do cliente.
4. Confira a prévia e confirme a importação. Na planilha fornecida, o sistema identifica 36 serviços, subtotal de R$ 557.405,70 e total de R$ 669.500,00, incluindo BDI e ajustes.
5. Abra a obra criada e acompanhe serviços, cronograma, medições e financeiro. A importação cria planejamento, não execução ou recebimento.
6. Em **Diário de obras**, registre o dia, equipe, atividades, materiais, ocorrências e fotos.
7. Em **Fornecedores e preços**, cadastre fornecedores e cotações; pesquise um produto para comparar preço unitário com frete.
8. Em **Relatórios**, escolha o documento e baixe PDF, DOCX, XLSX ou CSV. O orçamento individual também possui a aba “Exportar documentos”.

Os exemplos iniciais são fictícios. A planilha real não é pré-embutida nos arquivos públicos do site: selecione o arquivo no momento da apresentação.

## Publicar na Netlify

Nada foi publicado durante este trabalho.

- **Upload manual:** envie o conteúdo de **dist**, ou arraste essa pasta na área de publicação manual. Não publique a raiz do código como se fosse a versão compilada.
- **Por repositório:** Node 22; comando `npm run build`; diretório `dist`. O netlify.toml já está configurado.
- `_redirects` permite abrir e atualizar rotas internas.
- Para atualizar a instalação existente, mantenha o mesmo endereço. O armazenamento local é específico por navegador e domínio. Depois da publicação, atualize a página para carregar a nova versão.
- Não abra index.html por duplo clique: use HTTP em localhost ou HTTPS na hospedagem.

## Executar e testar o código

Recomendado: Node 22.17+ ou 24.

```bash
npm ci
npm run dev
npm run lint
npm run test
npm run build
npm run preview
```

- `lint`: verificação de tipos TypeScript.
- `test`: regras financeiras, importação, integridade, documentos e persistência. O caso com a planilha real é condicionado à variável abaixo; os demais testes usam dados sintéticos.
- `test:ui`: regressão dos fluxos originais em Chromium headless local.
- `test:auditoria`: novos fluxos e downloads, com a planilha de auditoria.

Para os testes que usam a planilha real:

```bash
ROCHA_TEST_XLSX="/caminho/arquivo-do-cliente.xlsx" npm run test
ROCHA_TEST_XLSX="/caminho/arquivo-do-cliente.xlsx" npm run test:auditoria
```

No PowerShell, defina `$env:ROCHA_TEST_XLSX` antes de executar o comando. Os testes de interface usam @sparticuz/chromium no Linux; em outros sistemas, adapte o caminho do Playwright para um Chromium local. Não é necessário instalar um navegador para compilar ou usar o aplicativo.

## Importação de Excel

Aceita **.xlsx, .xlsm e .csv**. Um .xls antigo deve ser salvo como .xlsx antes da importação. Macros e fórmulas não são executadas.

O reconhecimento procura cabeçalhos, identifica a aba de orçamento e distingue preço de referência e preço ofertado. Tabelas de preços, memória de cálculo e cronograma são preservados como origem, sem gerar milhares de serviços indevidos.

Modelos de órgãos diferentes podem exigir ajuste de cabeçalho e colunas na prévia. Fórmulas com resultado salvo são lidas; se um campo crítico não tiver resultado ou os totais divergirem, a importação é interrompida. Abra e salve a planilha no Excel quando faltar o resultado calculado. Não existe garantia de interpretar sem revisão todo modelo arbitrário de Excel.

O arquivo original é guardado no navegador e pode ser baixado novamente, mantendo suas fórmulas, imagens e formatação. As abas também podem ser consultadas na aplicação. O mesmo arquivo/aba não é importado duas vezes na mesma obra; códigos ou descrições já existentes também são sinalizados para evitar duplicação por um arquivo modificado.

O planejamento do arquivo é relativo. Informe a data de início; cada período é tratado como mês de 30 dias, coerente com o exemplo de prazo de 60 dias. O percentual executado começa em zero. Quantidade, preço unitário com precisão original, etapa, memória, BDI e origem são preservados. O BDI é distribuído entre os valores contratados dos serviços, fechando o total em centavos.

O preço da licitação não é interpretado como custo real. O custo previsto da obra importada fica “A definir” até ser informado na edição da obra.

## Relatórios e A4

PDF, DOCX e XLSX são gerados a partir do mesmo modelo de dados e paginação, sem capturar a tela do celular. O tamanho A4, margens, orientação, logotipo e quebras são definidos no documento. Relatórios largos usam paisagem. O PDF é a referência mais estável para impressão e compartilhamento.

- **PDF:** arquivo nativo para download, sem depender do diálogo de impressão do navegador.
- **DOCX:** tabelas e conteúdo editáveis, com página A4, cabeçalho e numeração.
- **XLSX:** aba Relatório preparada para impressão A4, com logotipo. Os valores visuais são formatados em português. Há uma aba oculta **Dados**, com números nativos para análise; use “Reexibir” no Excel para acessá-la.
- **CSV:** dados tabulares em UTF-8, separador ponto e vírgula e identificação da empresa. CSV é texto: não comporta logotipo em imagem, margens, tamanho A4 ou paginação.

Editar os arquivos no Word/Excel, trocar fontes ou alterar configurações de impressão pode modificar o resultado. Não force “todas as páginas em uma folha”: use a paginação A4 que já vem configurada.

## Dados locais e atualização da versão anterior

O banco IndexedDB mantém o mesmo identificador da versão anterior. A atualização acrescenta as coleções de orçamentos, diários e cotações sem apagar obras ou lançamentos existentes. Backups antigos são aceitos e recebem as novas coleções vazias.

Os dados permanecem somente neste navegador/dispositivo. Não há sincronização entre computador e celular, mesmo usando o mesmo login demonstrativo. Exporte um backup JSON antes de limpar o navegador, mudar de domínio ou restaurar os exemplos. O limite de importação de backup é 100 MB.

As permissões e senhas são demonstrativas, não uma barreira de segurança. O seletor de perfis é intencional para apresentação. Não use o protótipo como sistema definitivo de produção.

## Offline e PWA

O build gera o Service Worker com cache dos módulos, estilos, imagens e bibliotecas de importação/exportação. Aguarde o primeiro carregamento e a conclusão do cache antes de desconectar. Os testes verificaram recarga offline e exportação PDF de um orçamento já importado.

Android/desktop: instale pelo menu do navegador compatível. iPhone/iPad: Safari → Compartilhar → Adicionar à Tela de Início. Instalação em aparelho físico não foi certificada nesta auditoria.

## Estrutura

- `src/domain`: modelos, regras, ações, preços de fornecedores e testes.
- `src/imports`: leitura segura de planilhas, reconhecimento, prévia e importação transacional.
- `src/exports`: modelo único dos relatórios, paginação e geradores PDF/Word/Excel/CSV.
- `src/repositories`: persistência local e compatibilidade de backup.
- `src/pages` e `src/components`: interface e formulários.
- `scripts`: build do cache e verificações de interface.

Leia FUNCIONALIDADES.md, TESTES.md, ANALISE-DOS-ANEXOS.md e ROADMAP-SUPABASE.md para o escopo auditado e os limites desta demonstração.
