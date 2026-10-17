# Requisitos conferidos nos anexos

Foram lidas as mensagens do ZIP atualizado e transcritos localmente os 29 áudios do histórico. As conversões de áudio fornecidas separadamente correspondem às conversas recentes já presentes no histórico. Os requisitos foram consolidados por mensagem/data, evitando duplicação. A transcrição foi automática e foi utilizada para identificar o pedido, não como transcrição juramentada.

## Pedidos posteriores à apresentação de 15/10

| Origem | Pedido confirmado | Implementação |
| --- | --- | --- |
| Mensagem de 15/10 às 16:16 e áudio 00000041 | Importar a planilha pronta da licitação ganha; Carlos já possui software específico de orçamento | Módulo Orçamentos Excel, reconhecimento, prévia, criação de obra e serviços de acompanhamento |
| Mensagem de 15/10 às 17:02 | As planilhas variam conforme o órgão | Aliases de cabeçalhos, seleção da aba e ajuste de linha/colunas antes de confirmar |
| Mensagem de 15/10 às 17:17 e áudio 00000064 | Incluir diário de obras no protótipo para avaliação | Diário com data, responsável, equipe, jornada, tempo, atividades, materiais, equipamentos, segurança, ocorrências, visitas, próximas atividades e fotos |
| Áudio 00000072 de 16/10 | Cadastro de fornecedores e consulta do fornecedor com menor preço para determinado produto | Fornecedores vinculados a cotações, busca por produto, comparação por unidade e quantidade, consideração de frete, validade e histórico de compras |
| Solicitação atual de Mateus | Exportar DOCX, PDF, XLSX e CSV, com apresentação A4 e logotipo | Geradores de documentos independentes da viewport; PDF/DOCX/XLSX com A4 e marca; CSV tabular com identificação textual |

Conversas sobre proposta comercial, suporte, garantia, domínio e futura produção não foram transformadas em cobrança, integração ou publicação automática. A etapa continua sendo um protótipo local.

## Planilha recebida

Foram identificadas cinco abas:

- TAB EDIF SEM DES_JAN26: referência de preços, não itens contratados da obra.
- TAB INFRA SEM DES_JAN26: referência de preços, não itens contratados da obra.
- MEMORIA: quantitativos e memória de cálculo.
- ORÇAMENTO: 36 serviços agrupados em quatro etapas, com preços de referência e preços ofertados.
- CRONOGRAMA: distribuição por etapa em dois períodos de 30 dias.

O teste do arquivo real reconheceu subtotal ofertado de R$ 557.405,70, BDI de 20,11% e fechamento de R$ 669.500,00. A taxa e o total são tratados separadamente, preservando os resultados originais e os ajustes de arredondamento. Os preços ofertados possuem casas decimais além de centavos; essa precisão é guardada, sem substituir os valores por um desconto uniforme presumido.

A soma dos itens arredondados isoladamente difere em poucos centavos do subtotal calculado da planilha. O sistema distribui esse resíduo e o BDI de forma determinística para fechar o contrato em centavos inteiros. Os dados originais e o arquivo binário ficam preservados para conferência.

Não foram inferidos custo real, execução, faturamento, recebimento ou data de início a partir de informações que o arquivo não comprova.

## Limites de interpretação

O cliente mencionou um possível modelo de diário, mas não há um arquivo desse modelo nos anexos recebidos. Foram implementados campos gerais de diário com registro fotográfico e exportação, sem alegar reprodução de um formulário não fornecido.

O importador não promete compreender todo Excel arbitrário sem revisão. Layouts com cabeçalhos não reconhecidos ou resultados de fórmulas ausentes exigem conferência; a aplicação apresenta erros e opções de mapeamento em vez de inventar valores.
