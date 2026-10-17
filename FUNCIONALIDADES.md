# Funcionalidades da versão 2

## Novidades

### Orçamentos de licitação em Excel

- Leitura de XLSX, XLSM e CSV no próprio navegador, sem envio da planilha a serviços externos.
- Reconhecimento da aba de orçamento, cabeçalhos, código, descrição, unidade, quantidade, preços, total, etapas e observações.
- Identificação de dois conjuntos de preços; o arquivo fornecido utiliza os valores ofertados, preservando os valores de referência.
- Leitura dos resultados de fórmulas já salvos e preservação da expressão original. Macros não são executadas.
- Memória de cálculo relacionada por código e cronograma relacionado por etapa.
- Prévia e ajuste de cabeçalhos/colunas para modelos diferentes.
- Validação de itens, quantidades, preços e fechamento de subtotal; erros impedem a gravação.
- Importação transacional: obra, orçamento, serviços e histórico são salvos juntos.
- BDI e centavos residuais distribuídos para fechar o total exato; precisão original guardada para conferência.
- Bloqueio de arquivo/aba duplicados e de serviços já existentes na obra de destino.
- Consulta das cinco abas de origem e recuperação do arquivo original, byte a byte.
- Custo previsto fica a definir: o preço contratado não é tratado como despesa real.

### Diário de obras

- Cadastro, edição e exclusão confirmada por obra e data.
- Responsável, jornada, tempo, equipe, atividades, materiais, equipamentos, segurança/DDS, ocorrências, visitas e próximas atividades.
- Até oito fotos por diário, com redução local de tamanho e legenda.
- Pesquisa, filtro por data e consulta dentro da obra individual.
- Exportação do diário em PDF, DOCX, XLSX e CSV. Fotografias são incorporadas nos formatos que comportam imagens.
- Situações Rascunho e Conferido, sem alegar assinatura digital.

### Fornecedores e preços

- Cadastro de fornecedores com nome e contato, vinculado às cotações.
- Produto/material, unidade, quantidade, preço unitário, frete total, data, validade, prazo e disponibilidade.
- Pesquisa por produto ou fornecedor e consulta de compras anteriores.
- Menor preço calculado entre cotações válidas do mesmo produto, unidade e quantidade, incluindo frete por unidade.
- Atualização imediata do comparativo após editar ou excluir cotações.
- Cotações vencidas/indisponíveis não vencem a comparação. Histórico de compra não é tratado como promessa de preço atual.
- Descrições diferentes não são agrupadas por suposição; é necessário padronizar o nome do produto.

### Documentos

- Central com 20 tipos de relatório, incluindo orçamento importado, memória de cálculo, diário e fornecedores.
- PDF nativo, DOCX editável, XLSX com área de impressão e CSV UTF-8 brasileiro.
- PDF, DOCX e XLSX com A4, margens, orientação, marca e quebra de páginas definidas no documento, sem capturar o layout do celular.
- Cabeçalhos/tabelas repetidos, totais e linhas longas com quebra de texto.
- XLSX com apresentação em português e aba Dados oculta com números nativos para análise.
- CSV com identificação da empresa e neutralização de fórmulas. CSV não comporta imagem, margens ou paginação A4.

## Funcionalidades anteriores mantidas

- Dashboard com oito gráficos, indicadores e alertas derivados dos registros.
- Obras, serviços personalizáveis, duplicação de modelos e páginas individuais.
- Cronograma Gantt/simplificado, dependências, datas e progresso planejado/executado.
- Medições separadas de faturamentos e recebimentos, saldos por serviço e bloqueio de valores excessivos.
- Entradas, saídas, vencimentos, quitações parciais, parcelamento e caixa realizado/projetado.
- Compras vinculadas a despesas, sem somar o mesmo custo duas vezes.
- Usuários demonstrativos, permissões de criação/edição/exclusão e restrição por obra.
- Busca, filtros, ordenação, paginação, confirmação de exclusão e mensagens de erro/salvamento.
- Persistência IndexedDB, backup/importação JSON, restauração dos exemplos e início vazio.
- PWA e cache offline dos recursos necessários aos módulos e exportações.

## Limitações mantidas ou explicitadas

- Sem Supabase, autenticação segura ou sincronização entre dispositivos nesta etapa.
- Permissões e troca de perfis são apenas demonstrativas; não protegem dados de produção.
- Importação não substitui um motor universal de fórmulas do Excel. Modelos incomuns precisam de ajuste; fórmulas sem resultado crítico salvo precisam ser recalculadas no Excel.
- Não há consolidação automática de revisões concorrentes da mesma planilha, aprovação formal de aditivos ou emissão de orçamento fiscal.
- Um mês importado equivale a 30 dias; a data de início é escolhida pelo usuário.
- Quitações parciais continuam acumuladas em cada lançamento; não há livro bancário de eventos individuais.
- Gantt é editado por formulário, com uma dependência por serviço, sem arraste ou caminho crítico.
- Sem assinatura digital, emissão fiscal, conciliação bancária ou envio automático de documentos.
- Não há certificação de instalação física, WCAG integral ou comportamento de todos os editores Word/Excel. O PDF é a referência mais estável de impressão.
