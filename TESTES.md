# Auditoria da entrega v2 — 17/10/2026

## Resultado

- TypeScript: compilação e verificação de tipos aprovadas.
- 49 testes automatizados de domínio, importação e exportação aprovados, usando a planilha real anexada.
- 22 verificações dos fluxos originais e 15 verificações dos novos fluxos em navegador: aprovadas.
- Auditoria das dependências de produção: nenhuma vulnerabilidade conhecida reportada pelo npm nesta data.
- Build de produção e Service Worker gerados; funcionamento offline verificado.

## Evidências funcionais

A planilha enviada importou 36 serviços, quatro etapas, memória de cálculo e cronograma de dois períodos. As cinco abas e o arquivo original foram preservados. Total contratado: R$ 669.500,00; subtotal: R$ 557.405,70; BDI e fechamento: R$ 112.094,30. Preços de referência não são tratados como custos reais. Repetir a importação não duplica os serviços.

Foram verificados cadastro e edição do diário com fotografia, persistência após recarga, fornecedores e comparação do menor preço considerando quantidade, unidade, validade e frete. Backup inclui as novas coleções e fotos. As permissões e os fluxos anteriores foram exercitados.

As telas foram verificadas em sete larguras, de 320 a 1920 pixels. Os relatórios de orçamento foram baixados em PDF, DOCX, XLSX e CSV tanto no desktop quanto em largura de celular. O conteúdo textual dos PDFs desktop e celular coincidiu.

## Auditoria dos documentos

PDF nativo e conversões independentes de DOCX e XLSX foram conferidos em A4. O orçamento ficou em três páginas, o diário de teste com fotografia em uma página e o relatório financeiro largo em uma página A4 paisagem. Foram conferidos logotipo, valores, quebras e ausência de páginas extras vazias. CSV é tabular: não admite logotipo ou configuração de papel.

A paginação é calculada pelas dimensões do relatório, independente da tela. DOCX permanece editável; programas de escritório podem alterar a aparência ao substituir fontes ou configurações de impressão. Para reprodução visual fixa, use PDF. No XLSX, a aba Dados oculta preserva valores numéricos para cálculos, enquanto Relatório contém a apresentação de impressão.

## Reproduzir

```sh
npm ci
npm run lint
npm run build
npm run test
npm run test:ui
```

Para incluir o teste de integração com a planilha particular e os 15 fluxos novos:

```sh
ROCHA_TEST_XLSX='/caminho/planilha.xlsx' npm run test
ROCHA_TEST_XLSX='/caminho/planilha.xlsx' npm run test:auditoria
```

Sem essa variável, o teste unitário dependente do anexo é pulado: 48 passam e um fica pendente. Os scripts de navegador usam Chromium; ambientes Linux precisam das bibliotecas do navegador. Os anexos particulares e resultados de teste não integram o ZIP.

## Limites da entrega

Este é um protótipo local, com IndexedDB e autenticação demonstrativa. Não há sincronização entre dispositivos nem proteção de dados por servidor. A importação reconhece padrões e permite revisar o mapeamento antes de gravar; nenhum importador pode garantir reconhecimento de qualquer layout arbitrário. Fórmulas sem resultado salvo no Excel exigem recalcular e salvar a planilha antes da importação. Não executa macros. Consulte README.md para limites de tamanho, formatos e implantação.

Os testes registram os cenários exercitados; não constituem garantia de ausência absoluta de defeitos em dados ou ambientes ainda não testados.
