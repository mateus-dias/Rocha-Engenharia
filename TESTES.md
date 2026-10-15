# Verificações executadas

Data: 15/10/2026. Ambiente local de desenvolvimento, sem publicação externa.

## Resultado

- `npm run lint`: aprovado; checagem de tipos TypeScript.
- `npm run test`: **25 testes aprovados**.
- `npm run build`: aprovado, com geração do Service Worker e recursos offline.
- `npm run test:ui`: **22 verificações aprovadas**, usando Chromium headless local e os arquivos compilados.

## Testes de regras e persistência

1. Exemplo obrigatório: contratado R$ 1.000,00; medido R$ 200,00; recebido R$ 150,00; não medido R$ 800,00; medido não recebido R$ 50,00; contratado não recebido R$ 850,00.
2. Serviço de 70% com término ontem é classificado como atrasado.
3. Conclusão anterior ao prazo é reconhecida.
4. Serviço futuro não é automaticamente marcado como atrasado.
5. Planejamento linear com limites de 0 a 100%.
6. Planejamento por distribuição personalizada.
7. Bloqueio de medição acima do contrato.
8. Bloqueio de número duplicado no serviço.
9. Bloqueio de recebimento acima da medição.
10. Faturamento separado do recebimento.
11. Datas inconsistentes e progresso inválido recusados.
12. Cadastro e edição de obra.
13. Atualização de andamento e histórico.
14. Compra gera uma única obrigação, inclusive após edição.
15. Parcelamento preserva centavos e ajusta o fim do mês.
16. Exclusão de obra remove dados relacionados.
17. Medição com vínculo financeiro não pode ser excluída diretamente.
18. Duplicação de modelo não duplica movimentações.
19. Visualizador não pode gravar alterações.
20. Perfil Cliente possui obra atribuída.
21. Início vazio preserva perfis demonstrativos.
22. Importação aceita backup válido e recusa versão/referências inválidas.
23. Gravação e leitura por IndexedDB emulado.
24. Valores dos serviços demonstrativos totalizam os contratos das obras.
25. Dados demonstrativos incluem obra no prazo e obra concluída.

## Testes de interface

1. Login e carregamento do dashboard.
2. Oito gráficos renderizados e tooltip de dados funcional.
3. Cadastro de obra por formulário.
4. Edição de obra.
5. Persistência real após atualizar a página.
6. Cadastro de serviço na página da obra.
7. Atualização do percentual executado.
8. Medição e recebimento parcial.
9. Cadastro de despesa.
10. Compra com despesa vinculada.
11. Abertura direta das rotas dos módulos.
12. Download de relatório CSV.
13. Exclusão confirmada de obra e dependentes.
14. Restauração de dados demonstrativos.
15. Ausência de ações de escrita no perfil Visualizador.
16. Cliente com acesso somente à obra atribuída.
17. Sem overflow horizontal da página em 320, 360, 390, 768, 1024, 1440 e 1920 pixels.
18. Modal e formulário dentro da tela de 320 pixels.
19. Navegação pelo menu mobile.
20. Cache PWA, recarga e abertura de outra rota em modo offline.
21. Logout.
22. Ausência de erros JavaScript não tratados nas páginas percorridas.

Também foram inspecionadas renderizações locais do dashboard, gráficos e formulário mobile.

## O que não foi certificado ou testado em dispositivo físico

- Instalação efetiva em Android/iOS ou aparelhos de clientes.
- Teclado virtual real, leitores de tela e conformidade integral WCAG 2.2 AA.
- Safari, Firefox, televisores e todas as resoluções intermediárias.
- Publicação e execução em uma conta Netlify: o pacote está preparado, mas não foi publicado.
- Dados de produção, concorrência entre usuários, autenticação real, isolamento entre empresas ou sincronização remota.
- Fidelidade de impressão em todas as impressoras e navegadores. A impressão A4 está configurada em CSS; Salvar PDF depende do diálogo nativo.

As verificações de interface usam uma sessão temporária com dados fictícios. Nenhum resultado deve ser interpretado como homologação de segurança de produção.
