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

Em produção, VITE_DEMO_MODE=false exige autenticação Supabase e banco centralizado no endereço principal. O modo demonstrativo é um build separado para testes locais; parâmetros de prévia não substituem a autenticação em produção.

Na validação de entrega, os dois administradores passaram no login real. Gemini passou na geração, proposta de edição revisada e persistência após recarregar. Groq passou na geração e consulta de registros, com tratamento de limite por minuto. A planilha original passou em teste local com importação dentro do chat e persistência; o arquivo privado não deve ser incluído no repositório. A suíte passou com 77 testes, e a interface com 11 verificações mais o fluxo da planilha original. OpenRouter e voz em dispositivos reais ainda precisam de validação própria. Não interpretar esses resultados como garantia de disponibilidade permanente.

O cadastro público e a entrada anônima devem ficar desativados. Novos usuários são concedidos pelo administrador. Recuperação de senha por e-mail exige um endereço capaz de receber mensagens; contas sem caixa postal dependem da redefinição administrativa pelo titular.

## Dependências

DOMPurify foi atualizado para a versão corrigida usada na exportação PDF. Existem alertas em dependências transitivas Node de arquivamento e ferramentas de desenvolvimento que exigem análise de compatibilidade. Não executar audit --force indiscriminadamente, pois a sugestão pode remover funcionalidades de Excel. Não declarar auditoria sem alertas enquanto houver pendências.

## Assistente automático

O cliente envia pedidos sem selecionar provedores ou marcar autorização por mensagem. O roteamento do servidor tenta os provedores configurados em ordem e muda após falha, cota ou tempo excedido, dentro de um orçamento total de 20 segundos para IA. Cada chamada consome a cota interna; nunca há gravação durante as tentativas. O nome do provedor que respondeu aparece discretamente na conversa.

O acesso de leitura cobre os módulos de gestão autorizados ao perfil, por contexto inicial e consultas paginadas ao estado atual do banco. Credenciais e administração de permissões não são expostas ao modelo. Alterações continuam sujeitas a revisão, validação de campos, permissões e confirmação de gravação. A autorização operacional do titular permite usar os provedores habilitados sem checkbox repetitivo.

Quando todos os provedores falham, o chat oferece ações guiadas de consulta, cadastro, importação e relatórios. A indisponibilidade da rede ou do banco ainda impede gravações online. Cotas gratuitas externas permanecem aplicáveis, sem garantia de uso ilimitado.

Avisos calculados cobrem atrasos, vencimentos em aberto, despesas comprometidas acima do orçamento e medições aprovadas acima do contrato. Uma estimativa de conclusão usa o avanço médio desde o início; explicita a hipótese e não substitui o planejamento. Os avisos são atualizados com os dados carregados e exibidos dentro do sistema; não há promessa de monitoramento externo contínuo, push ou notificações com o aplicativo fechado.

As ações guiadas de contingência são renderizadas dentro da área rolável da conversa, sem ocupar o compositor fixo. O contexto inicial é reduzido para diminuir latência; consultas paginadas continuam disponíveis para todos os registros autorizados. O roteamento prioriza Groq, seguido de Gemini e OpenRouter, com limites por tentativa dentro do orçamento total.

### Importação e prevenção de compras

A leitura ignora linhas XML vazias ou apenas com zeros antes de carregar o Excel, sem modificar o arquivo original. Os limites de dados úteis, tamanho compactado e descompactado continuam ativos. O arquivo binário não é incorporado à transação: ficam os dados interpretados, células de origem, nome, hash e avisos. A importação passa por revisão e confirmação, tanto pela tela quanto pelo chat. Cronogramas genéricos são reconhecidos pelo conteúdo; percentuais e valores financeiros não são confundidos; a associação usa etapa e código hierárquico. Datas mensais usam calendário e não blocos de 30 dias.

A autenticação renovada do mesmo usuário preserva a revisão. Requisições locais são serializadas. Um conflito permite nova tentativa apenas para cadastro sem ID existente ou registro comprovadamente inalterado; alterações concorrentes no mesmo registro continuam bloqueadas, mantendo o formulário.

Almoxarifado registra saldo físico, reserva, unidade, fornecedor e prazo por obra. A composição informada em cada serviço (`materialPlan`) usa linhas `nome | quantidade total | unidade | prazo em dias`; o quinto campo opcional é saldo reservado especificamente ao serviço, usado apenas se não houver material correspondente no almoxarifado. Não há dedução técnica de insumos pelo título do serviço. O planejamento cruza composição, cronograma, avanço, saldo livre e compras confirmadas ainda não recebidas com entrega no prazo. A alocação de estoque é sequencial por data de início, evitando contar o mesmo saldo em duas etapas. Atualizações de estoque e compras devem ser conciliadas; entregas não lançam saldo físico automaticamente. Custo de paralisação só é estimado quando houver custo diário explicitamente informado.

`daily-planning` executa diariamente às 11h UTC (8h Brasília), registra relatórios por obra e mantém 30 dias desses relatórios automáticos, preservando o histórico operacional. Usa CAS com até três tentativas; nenhuma análise realiza compra ou altera cronograma por si só. As janelas disponíveis são 10, 15, 20 e 30 dias. Notificações Web Push exigem `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` (esta secreta, apenas servidor). O usuário ativa no Cronograma ou Configurações e permite no aparelho. As assinaturas ficam associadas à conta, são omitidas do estado entregue ao cliente e o servidor aceita apenas endpoints oficiais de push. Avisos externos são genéricos; detalhes permanecem no ambiente autenticado. A entrega exige navegador compatível, permissão e conectividade; não há WhatsApp.
