# Implantação do ambiente online

## Configuração do servidor

Configure as variáveis SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_SECRET_KEY nas Functions da Netlify. A chave secreta e as chaves dos provedores de IA nunca devem entrar no código, no repositório ou em variáveis VITE_. Execute a migração Supabase incluída no projeto e vincule os perfis administrativos aos identificadores Auth das contas criadas pelo titular.

O identificador do modelo de IA é uma configuração pública, não uma credencial. Mantenha habilitado o scanner de segredos da Netlify. Configure AI_FREE_PROVIDERS somente com provedores cuja conta e chave já tenham sido verificadas; a presença na lista não garante disponibilidade ou cota gratuita.

## Autenticação e dados

O ambiente online exige token Supabase válido. As Functions validam o usuário ativo e suas permissões antes de ler ou gravar. Alterações usam controle de versão e auditoria para impedir sobreposição silenciosa. Acesso direto às tabelas permanece restrito por RLS.

Cadastros de gestão permanecem no banco. Conversas ficam apenas na memória da sessão, limitadas a 100 mensagens, e reiniciam após 30 minutos sem atividade. Os pedidos externos usam histórico recente e os registros autorizados necessários. O agente pode consultar páginas adicionais dos registros por ferramenta validada no servidor, com até duas consultas adicionais por pedido e cota de uso.

## Experiência do assistente

O chat mantém o campo de escrita fixo e rola apenas as mensagens. A importação de Excel abre dentro da conversa, reconhece os dados e apresenta revisão antes de gravar. Operações de cadastro, edição e exclusão exigem revisão; o modelo não executa SQL nem controla permissões.

O microfone usa reconhecimento do navegador quando disponível ou transcrição pelo servidor quando configurada. A transcrição é revisada antes do envio. PWA depende de HTTPS, manifesto e suporte do navegador; instalar não concede funcionamento offline completo ao banco.

## Verificação da entrega

Build, testes unitários e testes de interface devem passar antes do deploy. A suíte de importação aceita ROCHA_TEST_XLSX para validar localmente uma planilha privada, sem incluí-la no repositório. Compare quantidade de serviços, totais, BDI, cronograma e recuperação de backup com o arquivo original.

Valide também dois administradores reais, leitura após atualização em outro dispositivo, isolamento por perfil, token inválido, usuário desativado, importação pelo chat, medições e financeiro, relatórios e instalação PWA em dispositivos reais. Modelos podem aparecer no catálogo e ainda recusar geração; só considere uma integração operacional após resposta generativa real e tarefa revisada com persistência confirmada.

Planos gratuitos têm limites e podem mudar. Não prometer uso ilimitado ou disponibilidade permanente. Se um provedor falhar, a interface informa a falha e oferece o processamento local de comandos reconhecidos.

O modo demonstrativo padrão permanece disponível durante a validação. O parâmetro /?online=1 seleciona o ambiente autenticado na sessão; /?online=0 retorna à demonstração. A troca definitiva para produção depende da validação real do ambiente.

## Dependências

DOMPurify foi atualizado para a versão corrigida usada na exportação PDF. Existem alertas em dependências transitivas Node de arquivamento e ferramentas de desenvolvimento que exigem análise de compatibilidade. Não executar audit --force indiscriminadamente, pois a sugestão pode remover funcionalidades de Excel. Não declarar auditoria sem alertas enquanto houver pendências.
