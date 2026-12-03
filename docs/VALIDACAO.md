# Relatório de validação — MData 0.1.0

**Data:** 3 de novembro de 2026  
**Estado geral:** VALIDADO LOCALMENTE

## Evidências executadas

| Verificação | Resultado |
|---|---|
| Sintaxe dos quatro módulos JavaScript | Aprovado |
| Testes unitários Node | 10/10 aprovados |
| Build estático em `dist/` | Aprovado |
| Carregamento em servidor local | Aprovado |
| Criação de nota pelo fluxo visual | Aprovado |
| Edição e salvamento manual no IndexedDB | Aprovado |
| Visualização ao vivo de Markdown | Aprovado |
| Busca por título e conteúdo | Aprovado |
| Grafo com 4 nós e wikilink resolvido | Aprovado |
| Erros do código da aplicação no console | Nenhum observado |

Os testes unitários cobrem escape de HTML bruto, bloqueio de protocolo inseguro, links seguros, extração de tags e wikilinks, normalização de pesquisa, texto para voz, imagens locais, construção de grafo, conexões, layout e validação de nomes.

## QA Perestroika Major 3

| Dimensão | Peso | Avaliação |
|---|---:|---:|
| Precisão | 25 | 23 |
| Didática | 15 | 14 |
| Design | 20 | 18 |
| Acessibilidade | 20 | 18 |
| Funcionalidade | 20 | 18 |
| **Total** | **100** | **91** |

Sem falha crítica observada no fluxo local testado. A nota não é “publicada”: trata-se de um artefato local validado.

## Pendências explícitas

- PENDENTE: inspeção em viewports reais 320×568, 360×800 e 430×932;
- PENDENTE: teste real no Safari/iOS, Firefox e Android Chrome;
- PENDENTE: auditoria Lighthouse/axe e leitor de tela;
- PENDENTE: teste de voz depende das vozes do ambiente;
- PENDENTE: teste de restauração de backup com anexos em dispositivo real;
- NÃO OBSERVADO: comportamento sob quota de armazenamento esgotada.
