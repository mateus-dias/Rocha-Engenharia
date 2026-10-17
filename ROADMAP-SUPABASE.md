# Evolução para produção

Nenhuma conexão Supabase, publicação, domínio ou cobrança foi configurada nesta atualização.

1. Validar com Carlos a importação do modelo recebido e outros modelos dos órgãos com os quais trabalha. Homologar o formulário de diário quando houver um modelo próprio.
2. Criar estrutura relacional por empresa para usuários, perfis, permissões, obras, serviços, orçamentos importados, versões, linhas de origem, memória, planos de cronograma, diários, fotos, fornecedores, produtos, cotações, compras, medições, faturamentos, recebíveis e eventos de quitação.
3. Usar precisão decimal para quantitativos e preços unitários de origem; manter valores contratuais e quitações em centavos inteiros. Preservar a reconciliação de BDI e arredondamentos.
4. Implementar autenticação real; remover o seletor livre de perfis e as senhas demonstrativas. Aplicar isolamento por empresa e obra com RLS e validação no servidor.
5. Armazenar planilhas e imagens em armazenamento privado, com política de acesso, limites, retenção, backups e URLs autorizadas. Não publicar documentos do cliente como arquivos estáticos abertos.
6. Substituir o repositório de snapshot por operações transacionais por entidade. Validar no servidor concorrência, idempotência da importação, limites de medição/faturamento e somas financeiras.
7. Criar fluxo de revisão de orçamento e aditivos: comparar versões, identificar itens adicionados/removidos e obter aprovação antes de alterar o contrato vigente.
8. Versionar planos e registrar eventos de progresso, pagamentos parciais, estornos e auditoria com autoria/data/antes/depois.
9. Definir sincronização offline com fila, conflitos e estados pendentes. O cache estático e os dados locais desta demonstração não representam sincronização com nuvem.
10. Implantar assinatura/conferência do diário conforme o processo aprovado, catálogo de produtos padronizado e histórico de cotações com validade, frete e volume.
11. Homologar documentos A4 com os modelos do cliente e editores/navegadores de destino. O PDF deverá ser a referência final quando for necessário preservar a aparência.
12. Concluir segurança, recuperação de desastre, LGPD, desempenho com volume real, testes em aparelhos físicos e plano de suporte.

O banco local conserva o identificador da versão anterior e migra as novas coleções sem apagar os registros. Essa compatibilidade de demonstração não dispensa uma migração validada e transacional para produção.
