# MData

Editor Markdown local-first, mobile-first e sem backend. O MData reúne edição, visualização segura, organização em pastas, importação e download, busca contextual, grafo 2D e leitura por voz.

## Executar localmente

Requisito: Node.js 20 ou superior. O aplicativo não possui dependências de produção.

```bash
./start.sh          # macOS / Linux
.\start.bat         # Windows (ou duplo clique)
```

Os scripts verificam o Node.js, geram `dist/` e sobem um servidor estático sem dependências (`scripts/serve.mjs`) em `http://127.0.0.1:4173`. Use `PORT=8080` para trocar a porta e `HOST=0.0.0.0` para acessar pelo celular na rede local.

Alternativa manual:

```bash
npm run build
npx serve dist
```

Também é possível servir a raiz com qualquer servidor HTTP local. Abrir `index.html` diretamente por `file://` não é recomendado porque service workers e módulos ES têm restrições nesse modo.

## Verificar

```bash
npm run check
npm test
npm run build
```

## Funcionalidades do MVP

- cofre interno persistente em IndexedDB;
- notas `.md` e pastas, com criação, renomeação, movimentação, duplicação e lixeira;
- editor e visualizador Markdown com atualização ao vivo;
- importação de Markdown, imagens e backup MData;
- download individual e backup completo em JSON;
- busca em título, conteúdo e tags;
- grafo 2D derivado de `[[wikilinks]]` e tags compartilhadas;
- síntese de voz com voz, velocidade, tom, pausa e retomada;
- PWA com cache offline após o primeiro carregamento;
- navegação por teclado, foco visível, movimento reduzido e estrutura semântica.

## Modelo local e limites

Os dados ficam no armazenamento do navegador associado à origem em que o MData foi servido. Não há backend, conta, analytics ou telemetria. O backup é necessário para trocar de navegador, origem ou dispositivo.

A Web Speech API depende do navegador e do sistema operacional; algumas vozes podem usar serviços do próprio sistema. O MData não controla essa implementação. O acesso direto a uma pasta real não foi adotado no MVP porque a File System Access API não é uniforme em iOS/Safari/Firefox.

## Estrutura

- `index.html`: shell e acessibilidade da aplicação;
- `src/app.js`: estado e fluxos de interface;
- `src/db.js`: persistência e validação local;
- `src/markdown.js`: renderização Markdown segura;
- `src/graph.js`: grafo e layout SVG 2D;
- `src/styles.css`: design mobile-first e breakpoints;
- `sw.js`: cache offline;
- `tests/`: testes unitários de segurança, parsing e grafo;
- `docs/`: especificação e relatório de validação.
