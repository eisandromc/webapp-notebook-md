# Especificação funcional e técnica — MData

**Versão:** 0.1.0 — MVP local-first  
**Estado:** VALIDADO LOCALMENTE  
**Produto:** MData  
**Linha:** Perestroika Major 3

## 1. Visão do produto

MData é um editor de conhecimento em Markdown para uso local. A aplicação permite criar, editar, visualizar, organizar, pesquisar, conectar e ouvir notas sem exigir conta ou backend. O modelo mental é um cofre de conhecimento: arquivos Markdown, pastas, imagens locais, conexões explícitas e backup transportável.

## 2. Decisões de experiência

O produto é mobile-first. Em telas pequenas, uma área principal é exibida por vez e a navegação inferior concentra Editor, Busca, Grafo e Arquivos. No desktop, editor, visualizador e explorador aparecem simultaneamente.

| Faixa | Composição |
|---|---|
| 0–767 px | Editor ou visualizador; navegação inferior; ação flutuante |
| 768–1099 px | Editor e visualizador em duas colunas |
| ≥1100 px | Editor, visualizador e arquivos em três colunas; navegação lateral |

A identidade usa fundo marfim claro, texto azul-marinho, azul como ação principal, violeta para relações e coral para ações secundárias. Não há dependência de tema verde nem de dark mode.

## 3. Escopo funcional

### 3.1 Editor e visualizador

- criação e edição de notas `.md`;
- salvamento automático após 500 ms e comando manual `Ctrl/Cmd + S`;
- atalhos de títulos, negrito, itálico, listas, tarefas, links e imagens;
- visualização segura de títulos, parágrafos, listas, tarefas, citações, links, código e imagens locais;
- HTML bruto exibido como texto, nunca executado;
- abertura de notas por `[[wikilinks]]`.

### 3.2 Arquivos e pastas

- criar pastas e notas;
- renomear, duplicar e mover notas;
- mover para a lixeira e restaurar;
- filtrar o cofre;
- importar `.md`, `.markdown`, imagens permitidas e backup `.json`;
- importar uma pasta escolhida pelo usuário, preservando o primeiro nível como pasta do cofre;
- baixar nota individual e backup completo.

### 3.3 Busca contextual

A busca local é tolerante a acentos e cobre título, texto Markdown convertido para conteúdo legível e tags. O resultado abre a nota no editor. Filtros disponíveis: tudo, título, conteúdo e tags.

### 3.4 Grafo 2D

O grafo usa SVG nativo e um layout radial determinístico, viável em JavaScript sem motor 3D. As conexões são:

- linha contínua violeta: `[[wikilink]]` resolvido pelo título;
- linha tracejada coral: primeira tag compartilhada entre duas notas.

O MVP limita a visualização a 60 notas para manter legibilidade e custo previsível. Cada nó funciona com mouse, toque e teclado e possui alternativa em lista.

### 3.5 Leitura por voz

A leitura usa Web Speech API. O usuário pode iniciar, pausar, retomar e parar; também escolhe voz, velocidade e tom. A disponibilidade e o funcionamento offline dependem do navegador, do sistema operacional e da voz instalada.

## 4. Arquitetura

```mermaid
flowchart TD
    UI[Interface responsiva] --> APP[Estado da aplicação]
    APP --> MD[Markdown seguro]
    APP --> GRAPH[Grafo SVG 2D]
    APP --> SPEECH[Web Speech API]
    APP --> DB[IndexedDB]
    DB --> BACKUP[Importação e backup]
    SW[Service worker] --> UI
```

Não existe backend. IndexedDB armazena notas, pastas, anexos e preferências. O service worker mantém o shell disponível depois do primeiro carregamento. O backup JSON possui versão de esquema e incorpora imagens como data URLs.

## 5. Modelo de dados

| Entidade | Campos principais |
|---|---|
| Folder | `id`, `name`, `folderId`, `createdAt`, `updatedAt`, `deletedAt` |
| Note | `id`, `name`, `folderId`, `content`, `createdAt`, `updatedAt`, `deletedAt` |
| Attachment | `id`, `name`, `type`, `size`, `blob`, `createdAt` |
| Setting | `key`, `value` |

O campo `deletedAt` implementa lixeira reversível. UUID é usado quando disponível, com fallback local para navegadores antigos.

## 6. Segurança e privacidade

- Content Security Policy bloqueia conexões, objetos, bases e frames externos;
- nenhum HTML do usuário é injetado sem escape;
- links aceitam apenas HTTPS, HTTP, `mailto`, âncoras e caminhos relativos;
- imagens aceitas: PNG, JPEG, WebP e GIF; SVG importado fica fora do MVP;
- limite de 2 MB por nota, 8 MB por imagem e 50 arquivos por lote de importação;
- nomes rejeitam separadores, controles e travessia de diretório;
- não há analytics, telemetria ou chamada de rede da aplicação.

## 7. Acessibilidade

- skip link e landmarks semânticos;
- foco visível com contraste;
- alvos interativos de aproximadamente 44 px;
- navegação do grafo por teclado;
- alternativa textual do grafo;
- opção de movimento reduzido e suporte a `prefers-reduced-motion`;
- rótulos em controles e região de status para salvamento e avisos.

## 8. Critérios de aceite do MVP

1. Uma nota criada permanece após recarregar a página na mesma origem.
2. Markdown perigoso não cria elemento executável.
3. Download individual preserva o conteúdo UTF-8 da nota.
4. Backup exportado pode ser reimportado no mesmo formato de esquema.
5. Busca encontra termos em título, conteúdo e tags.
6. `[[wikilinks]]` resolvidos aparecem no grafo e abrem a nota.
7. Mobile apresenta uma área principal por vez e navegação inferior.
8. Desktop apresenta as três colunas previstas.
9. A lixeira permite restaurar itens.
10. Ausência da Web Speech API desabilita leitura sem impedir a edição.

## 9. Limites e próximos incrementos

**PENDENTE:** teste em dispositivos reais iOS e Android, auditoria automatizada de acessibilidade, backup ZIP, pastas aninhadas visuais, sincronização opcional e empacotamento desktop.  
**NÃO OBSERVADO:** funcionamento de vozes específicas offline e limites de quota em todos os navegadores.  
**FORA DO MVP:** grafo 3D, similaridade semântica automática, colaboração em tempo real e dependência de nuvem.
