# Evolução para uma versão de produção

Nenhuma conexão, chave ou projeto Supabase está incluído neste protótipo.

1. Validar com Carlos os serviços, medições, critérios de aprovação, planejamento e relatórios antes de fechar o escopo definitivo.
2. Criar modelo relacional por empresa: empresas, membros, perfis/permissões, clientes, fornecedores, obras, autorizações de obra, serviços, dependências, pontos de planejamento, registros de avanço, medições, faturamentos, recebíveis, despesas, eventos de quitação, compras e auditoria.
3. Utilizar bigint para centavos e tipos date para datas de negócio. Preservar quantidade com precisão decimal adequada e UUIDs. Criar chaves estrangeiras, índices, unicidade por empresa/obra e restrições de soma em transações.
4. Implementar autenticação real por Supabase Auth; remover senhas locais, login demonstrativo e seletor livre de perfis. Provisionar administradores pelo processo autorizado de convite.
5. Aplicar RLS em todas as tabelas, isolando empresas e obras; validar autorização no backend e no banco. Nunca expor service-role na interface. Testar leitura e escrita entre organizações e perfis.
6. Substituir o Repository IndexedDB por implementação Supabase e repositórios por entidade. Manter regras puras do domínio e repetir os testes no servidor, dentro de transações que impeçam concorrência e medições acima do contratado.
7. Registrar cada pagamento parcial como evento individual, com data, valor, reversão e referência. Derivar saldo e fluxo de caixa dos eventos, em vez do campo acumulado demonstrativo.
8. Manter planos versionados, aditivos aprovados, linha de base de cronograma, histórico imutável de progresso e múltiplos predecessores. Validar redistribuição e efeitos nos sucessores.
9. Implementar auditoria de usuário/data/antes/depois no servidor; backups, recuperação, exportações e política de retenção. Criar plano de migração dos JSONs locais com relatório de conflitos e validação.
10. Definir se haverá offline em produção. Se houver, projetar fila local, sincronização, resolução de conflitos, idempotência e indicadores de dados pendentes. Não confundir o cache estático atual com sincronização offline.
11. Complementar relatórios com XLSX, PDF independente, filtros específicos e totais por período; homologar os documentos A4 com o cliente.
12. Realizar homologação de acessibilidade, desempenho com volume real, revisão de segurança, testes em aparelhos e navegadores alvo, LGPD e operação de suporte.

A troca de persistência não exige reescrever os componentes, mas exige adaptar o contrato hoje baseado em snapshot para operações transacionais paginadas por entidade. O protótipo não é uma implementação pronta dessa migração.
