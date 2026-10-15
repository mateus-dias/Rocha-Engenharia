# Funcionalidades implementadas

## Acompanhamento

- Dashboard calculado a partir dos registros salvos, com obras, contratado, medido, faturado, recebido, pendências, custos, caixa e resultados.
- Oito gráficos: avanço físico, valores financeiros por obra, fluxo realizado, situação das obras, recebimentos, despesas por categoria, Curva S e caixa previsto.
- Tooltips e consulta alternativa dos dados em tabela, incluindo acesso por toque e teclado aos controles.
- Filtros globais de obra, cliente e situação calculada; período dos gráficos temporais e despesas; agrupamento diário, semanal e mensal do fluxo.
- Cards de obras, serviços atrasados, vencimentos, próximas atividades e ranking de saldos a receber.
- Cada gráfico compara grandezas com unidades identificadas. Na Curva S, todas as séries usam percentuais, inclusive o financeiro normalizado pelo contratado.

## Obras e serviços

- Cadastro, edição, exclusão confirmada e duplicação de obras como modelos, sem copiar movimentações financeiras.
- Página individual com resumo, serviços, cronograma, medições, financeiro, compras, relatórios e histórico.
- Serviços livres, com etapa, quantidade, unidade, preço, valor global, datas, responsável e percentual executado.
- Reordenação pelo campo Ordem, duplicação e conclusão de serviço.
- Dependência de um serviço predecessor por item, com bloqueio de ciclos e de início incompatível no momento da gravação. Não há reprogramação automática dos sucessores.
- Planejamento acumulado por pontos de data e percentual, com interpolação; na ausência de pontos, estimativa linear.
- Gantt de consulta e navegação por janelas, com edição das datas por formulário; visão simplificada acessível no celular.
- Atraso quando a conclusão prevista passou e o serviço está incompleto; atenção quando o executado está mais de 10 pontos percentuais abaixo do planejado. Conclusão antecipada reconhecida.
- Percentual físico consolidado ponderado pelo valor de cada serviço, sem convertê-lo em recebimento.

## Medições e financeiro

- Medições por serviço com número, data, quantidade, percentual e valor; aprovação/rascunho; valores aprovados compõem os indicadores.
- Contratado, medido, faturado e recebido separados. Faturamento não altera caixa.
- Recebimentos vinculados a medições, com quitação parcial; saldos por serviço.
- Bloqueios de excesso de medição, repetição do número no serviço, faturamento excessivo e recebimento acima do medido.
- Para medir além do contrato, altere explicitamente o valor contratado do serviço e registre a justificativa em Observações; não há documento formal de aditivo nesta versão.
- Lançamentos de entrada e saída, competência, vencimento, quitação, categoria, contraparte, obra e serviço.
- Situação derivada de valores e vencimentos: pendente, parcial, quitado e vencido, além de previsto/cancelado.
- Parcelamento mensal de lançamentos novos, sem medição vinculada e sem quitação inicial, com preservação dos centavos. Parcelas vinculadas a uma medição podem ser cadastradas individualmente.
- Saldo realizado = recebido − pago. Projetado = saldo realizado + entradas pendentes − saídas pendentes.
- Resultado previsto = contratado − custo orçado; margem = resultado previsto / contratado. Resultado realizado apresentado como caixa, sem alegar lucro contábil.

## Compras e contatos

- Materiais, fornecedor, quantidade, unidade, preço, entrega prevista/real e situação da compra.
- Despesa vinculada gerada e atualizada automaticamente. A compra não é somada novamente ao custo financeiro.
- Pagamento da compra editado no Financeiro; total e obra editados na própria compra.
- Clientes e fornecedores com cadastro próprio; vínculo nos formulários de obra/lançamento usa o nome informado.

## Relatórios e dados

- Central com 16 opções de relatórios, filtros e tabelas extraídas dos módulos.
- Exportação CSV com separador brasileiro e BOM UTF-8; impressão A4 em paisagem e opção Salvar PDF pelo navegador.
- Dados fictícios consistentes, restauração confirmada e início vazio.
- Backup JSON completo com validação estrutural, versão e referências na importação.
- Persistência no IndexedDB após atualizar ou fechar a página.

## Experiência e demonstração

- Logotipo original extraído do PDF; versões para interface, ícones e PWA.
- Login demonstrativo funcional, logout e troca de perfil.
- Perfis Administrador, Gestor, Engenheiro, Financeiro, Compras, Cliente e Visualizador, com permissões de criação, edição e exclusão por módulo, exportação e configurações.
- Restrição de obras por usuário e perfil Cliente. O Administrador conserva acesso completo. Não há segurança real: tudo é local e o seletor de perfis é livre para apresentação.
- Busca global de obras; busca, filtro, ordenação e paginação nos cadastros.
- Estados vazios, feedback, confirmação de exclusão, erros compreensíveis, foco visível e modal com controle de foco nativo.
- Layout adaptável, menu mobile, formulários em uma coluna, rolagem interna nos modais e tabelas com rolagem própria.
- Manifesto, cache offline versionado e orientação de instalação para Android/desktop e iOS.

## Limitações explicitadas

- Sem sincronização, banco remoto, envio de e-mail, anexos de obra, autenticação segura ou permissões no servidor.
- Perfis locais incluem senhas demonstrativas legíveis, propositalmente sem segurança de produção.
- Histórico físico começa nos registros salvos; não há reconstrução de execução anterior. Dados anteriores ao primeiro registro são insuficientes para comprovar avanço real. Não se desenham avanços reais futuros.
- Quitação parcial acumulada por lançamento; a evolução financeira histórica usa o valor quitado e sua data atual, sem preservar eventos bancários independentes. Não é um extrato contábil.
- Cronograma é editado por formulário, não por arraste; uma dependência por serviço; sem caminho crítico ou redistribuição automática.
- Sem XLSX nativo, geração PDF autônoma, calendário, simulador de cenários ou editor de múltiplos predecessores. Extras opcionais ficaram para evolução.
- A aparência foi inspecionada em renderizações locais. Não há certificação WCAG, teste em TV, teclado virtual real, aparelhos físicos ou garantia de instalação em todos os navegadores.
