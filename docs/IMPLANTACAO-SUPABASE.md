# Implantação segura — Rocha Engenharia 3.0

## Estado do trabalho

O código implementa a integração; criar arquivos não cria uma conta, não executa SQL e não publica um banco. Só considere a integração concluída depois da validação real descrita abaixo. A criação das contas Outlook e Supabase e o aceite de termos exigem participação do titular.

## Contas

Criar endereço Outlook exclusivo para a administração do projeto e conta Supabase com esse endereço. Guardar senha e recuperação em gerenciador de senhas do titular. Não confundir essa conta administrativa com os dois usuários de acesso ao aplicativo.

Criar projeto Supabase Free exclusivo para Rocha Engenharia; não aceitar upgrade ou fornecer cartão automaticamente. Registrar a região e as cotas exibidas no painel. Configurar Site URL para https://rochaengenharia.netlify.app e permitir a URL /?onboarding=1 nos redirecionamentos de Auth. Manter confirmação de e-mail; impedir cadastro público se o ambiente for apenas por convite. Avaliar SMTP próprio: o serviço padrão de Auth possui restrições de destinatários e envio que podem impedir convites aos dois endereços solicitados.

## Banco e usuários

1. Executar supabase/migrations/202612030001_workspace.sql no projeto correto. RLS ativada e sem acesso direto de anon/authenticated ao documento e à auditoria. A Function valida JWT com getUser e aplica o escopo e as permissões no servidor.
2. Configurar localmente SUPABASE_URL, SUPABASE_SECRET_KEY e SITE_URL via ambiente seguro. Não colocar valores reais em arquivos versionados, mensagens ou campos VITE_.
3. Executar `node scripts/bootstrap-supabase.mjs`. O comando só inicializa banco vazio; recusa substituir uma instalação existente. Convida/vincula mateus.dias@mateusdiastech.com.br e admin@rochaengenharia.com.br com os IDs reais do Supabase Auth, sem senha padrão. Os titulares precisam receber os convites e definir suas senhas. O segundo endereço precisa possuir caixa de e-mail funcional; domínio ou caixa não são criados por Supabase Auth.
4. Se convites forem bloqueados por SMTP ou rate limit, corrigir a configuração e repetir o bootstrap. Ele consulta usuários existentes antes de convidar e não duplica o mesmo e-mail. Conferir a situação no Auth e o registro inicial em rocha_workspace antes de continuar.

## Netlify

Definir, com escopo Functions: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_SECRET_KEY. A chave administrativa é secreta. config.mts retorna SOMENTE URL e chave pública. Produção não usa VITE_DEMO_MODE=true.

Build: `npm run build`. Publish: dist. Functions: netlify/functions (fora de dist). Executar implantação de teste e verificar login, persistência, conflito de versão e restrição por obra antes de publicar em produção. O Service Worker não intercepta /.netlify/ nem armazena respostas privadas.

## Assistente e provedores

O motor próprio executa consultas e comandos estruturados sem API de IA. Não é um modelo generativo treinado. Conhece os campos, regras, permissões e cálculos da aplicação. Respostas não reconhecidas geram pedido de esclarecimento, não dados inventados.

Integrações opcionais: Gemini, Groq e OpenRouter. AI_FREE_PROVIDERS é uma lista separada por vírgulas; configure apenas os provedores com conta e modelo elegíveis a uso gratuito. Os modelos são variáveis de ambiente porque disponibilidade e nomes mudam. OpenRouter só aceita modelos cujo nome termina em :free. Grok NÃO é habilitado como API gratuita: acesso gratuito ao site de um chatbot não significa API gratuita.

Chaves: GEMINI_API_KEY/GEMINI_MODEL, GROQ_API_KEY/GROQ_MODEL, OPENROUTER_API_KEY/OPENROUTER_MODEL. Opcional GROQ_TRANSCRIBE_MODEL (padrão whisper-large-v3-turbo). Todas somente no servidor. Não ative cobrança automática. Sem chaves, seleção de provedor ou autorização do usuário, o motor próprio continua disponível. Falha ou cota do provedor retorna ao motor próprio, sem tentar contornar limites.

Pedidos e contexto reduzido só são enviados depois da seleção do provedor e autorização na tela. Não são enviados senhas, fotos, planilhas originais e contatos. Políticas de fornecedores podem permitir uso de conteúdo para melhoria de modelos em planos gratuitos; verificar antes de transmitir dados confidenciais do cliente.

## Limites que precisam ser conhecidos

- Gratuidade ilimitada, créditos eternos e compreensão de qualquer pedido não podem ser garantidos.
- Esta primeira integração conserva o estado de domínio em um documento JSONB transacional. O limite operacional é 4 MB por ambiente/operação, com anexos incluídos; não é uma solução de armazenamento ilimitado. Para volume maior de fotos e planilhas, evoluir para registros normalizados e Storage privado antes de ultrapassar esse limite.
- A versão de produção requer internet para login, leitura atualizada e gravações. PWA permite instalação e cache da interface; não há promessa de sincronização de escritas offline.
- Outros usuários consultam os dados atuais ao carregar/atualizar. Escritas usam versão otimista; conflito é recusado, sem sobrescrever silenciosamente dados novos.
- Importações/restaurações completas são exclusivas do administrador. Usuários são convidados pela tela segura; o assistente não atribui funções administrativas.
- O contexto de IA limita até 120 registros por módulo. Os indicadores oficiais são calculados sobre todos os registros autorizados, mas o modelo não deve tirar conclusões de ausências no contexto limitado.
- Conversas não são persistidas; ao recarregar o chat começa novo. Dados de gestão confirmados continuam no banco.
- Microfone: reconhecimento do navegador quando suportado; alternativa Groq por gravação de até 60 segundos/3 MB. Nunca envia automaticamente a transcrição ao agente: o texto é revisado antes.

## Aceite técnico obrigatório antes de afirmar que está pronto

Testar os dois administradores reais; cadastro no computador e leitura após atualização no celular; perfil limitado sem acesso a outra obra; token inválido e usuário desativado bloqueados; importação do modelo Excel e cronograma; comparação previsto/realizado, Gantt/Curva S; medições/faturamentos/recebimentos distintos; compra e financeiro vinculados; diário; PDF/XLSX/CSV A4; PWA Android/iOS; fluxo de redefinição de senha; cota/erro de IA; backup e restauração. Registrar quais testes usaram banco real e quais usaram mocks.

## Validação real em 07/12/2026

- Duas contas Auth criadas pelo titular, com confirmação administrativa porque os endereços não recebem e-mails; perfis Administrador vinculados ao ambiente real.
- Banco inicializado sem dados demo. Login real de Mateus confirmado; cadastro da obra técnica VALIDACAO TECNICA 0712 pelo chat, gravação e leitura após recarregar confirmados. Pedido sem token à Function workspace recebeu HTTP 401.
- Variáveis Supabase e Gemini configuradas. Gemini autentica o catálogo de modelos, mas geração de texto retornou HTTP 503 com gemini-3.8-flash e gemini-3.1-flash-lite. Não afirmar IA operacional antes de resposta generativa real e ação revisada.
- URL /?online=1 seleciona o teste autenticado somente nesta sessão do navegador. /?online=0 retorna à demonstração. A demonstração padrão foi preservada até passar a validação completa.
- Groq e OpenRouter dependem de login, aceites e emissão/configuração das chaves. Nenhuma cobrança foi ativada.
- O agente dispõe de consulta paginada validada pelo servidor para localizar registros além do contexto inicial. Até duas consultas adicionais por pedido, com proteção por perfil e cota. Testes cobrem 160 registros, totais antes de paginar e restrição de obras.
- Importação Excel abre dentro da conversa, com reconhecimento e revisão do importador existente antes de gravar. A planilha original do cliente ainda precisa ser usada na validação final.
