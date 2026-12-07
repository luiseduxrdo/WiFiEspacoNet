# Melhorias de Design — WiFiEspacoNet

> Documento de acompanhamento das edições de design.
> Cada bloco será implementado apenas após aprovação.

---

## Bloco 1 — Acessibilidade e Contraste (WCAG AA)

**Prioridade:** Alta | **Esforço:** Baixo | **Status:** Concluido

### O que será feito:
- Escurecer o verde dos botões de `#7AB517` para `#5a8a0f` (texto branco legível)
- Escurecer placeholder dos inputs de `#b0b0b0` para `#8a8a8a`
- Ajustar cor do texto secundário onde necessário
- Garantir ratio mínimo de 4.5:1 em todos os textos

### Arquivos afetados:
- `style.css` (variáveis e regras de cor)

---

## Bloco 2 — Escala Tipográfica e Espaçamento

**Prioridade:** Média | **Esforço:** Médio | **Status:** Concluido

### O que será feito:
- Padronizar tamanhos de fonte em uma escala consistente: `0.75rem`, `0.8125rem`, `0.875rem`, `1rem`, `1.125rem`, `1.25rem`
- Eliminar valores arbitrários (0.73rem, 0.78rem, 0.82rem, 0.83rem, 0.85rem, etc.)
- Padronizar espaçamentos em múltiplos de 4px: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`
- Eliminar valores soltos (6px, 7px, 10px, 11px, 14px, 18px, etc.)

### Arquivos afetados:
- `style.css`

---

## Bloco 3 — Responsividade Aprimorada

**Prioridade:** Alta | **Esforço:** Médio | **Status:** Concluido

### O que será feito:
- Adicionar breakpoint intermediário para tablet (`600px - 1024px`)
- Mudar grid de `420px + 1fr` fixo para layout mais flexível
- Aumentar `max-width` de `1100px` para `1280px` para acomodar 3 colunas
- Ajustar preview e histórico para não ficarem comprimidos entre 860px e 950px
- Melhorar touch targets em mobile (min 44px)

### Arquivos afetados:
- `style.css` (media queries e grid)

---

## Bloco 4 — Hierarquia Visual e Destaque do Preview

**Prioridade:** Média | **Esforço:** Médio | **Status:** Concluido

### O que será feito:
- Adicionar borda sutil colorida (laranja) no card de preview para destaque
- Diferenciar visualmente o botão "Baixar COMBO" das ações secundárias
- Agrupar botões de download com separador visual (primário vs secundários)
- Melhorar estado vazio do preview com ícone ilustrativo
- Melhorar estado vazio do histórico com ícone + texto mais convidativo

### Arquivos afetados:
- `style.css`
- `index.html` (ícones SVG nos estados vazios)

---

## Bloco 5 — Header e Presença de Marca

**Prioridade:** Baixa | **Esforço:** Médio | **Status:** Concluido

### O que será feito:
- Redesign do header com mais presença visual
- Adicionar subtítulo descritivo ("Ferramenta interna")
- Melhorar espaçamento e proporção do logo
- Adicionar gradiente sutil ou background com mais personalidade

### Arquivos afetados:
- `style.css`
- `index.html` (estrutura do header)

---

## Bloco 6 — Microinterações e Estados de Loading

**Prioridade:** Média | **Esforço:** Médio | **Status:** Concluido

### O que será feito:
- Adicionar skeleton loading nos cards ao carregar a página
- Adicionar estado de loading visual nos botões de download (spinner + texto)
- Transição suave ao mostrar/ocultar seção Enterprise
- Melhorar animação do toggle de "Rede oculta"
- Feedback visual ao copiar/baixar (toast de confirmação)

### Arquivos afetados:
- `style.css` (animações e keyframes)
- `app.js` (lógica de estados)
- `index.html` (estrutura do toast)

---

## Bloco 7 — Refinamento da Seção Enterprise

**Prioridade:** Média | **Esforço:** Baixo | **Status:** Concluido

### O que será feito:
- Trocar borda `dashed` por borda `solid` sutil com destaque lateral (left-border colorido)
- Melhorar background da seção (mais integrado ao design)
- Ícone de cadeado no título da seção
- Transição animada ao expandir/recolher

### Arquivos afetados:
- `style.css`
- `index.html` (ícone no título)

---

## Bloco 8 — Performance de Assets

**Prioridade:** Alta | **Esforço:** Baixo | **Status:** Reprovado

### O que será feito:
- Otimizar `wifi.png` (2.9MB atual — alvo: ~100KB)
- Converter imagens para WebP com fallback PNG
- Adicionar `loading="lazy"` nas imagens não-críticas
- Minificar CSS para produção

### Arquivos afetados:
- `assets/wifi.png` (recompressão)
- `index.html` (atributos de loading)
- `style.css` (minificação)

---

## Bloco 9 — Revisão de UX (30 itens)

**Prioridade:** Alta | **Esforço:** Grande | **Status:** Concluído

Revisão completa feita do ponto de vista de quem usa a ferramenta. 29 itens aprovados
como propostos; o item 15 foi ajustado (qualidade máxima sempre, sem seletor).

### Salvar e histórico
1. Prévia ao vivo enquanto digita; o botão "Gerar" virou "Salvar no histórico".
2. Salvar não duplica: o formulário fica vinculado ao registro; mudanças viram
   "Salvar alterações" (atualiza) e há "Salvar como nova". Antes de criar um registro
   com o mesmo SSID e contrato, o sistema pergunta: Cancelar, Salvar outro ou Atualizar existente.
3. Aviso de sucesso ao salvar; em caso de falha, aviso persistente com "Tentar de novo"
   e a mensagem do servidor (ou "sem conexão").
18. Antes de "Abrir/Editar" substituir um formulário não salvo, confirma.
19. Faixa fixa "Editando X · contrato Y" com "Sair sem salvar" (ou "Desfazer alterações").
    O item vinculado fica marcado no histórico.
20. Itens do histórico: clicar no nome abre na prévia; "Editar"; menu ⋯ com
    "Usar como base para nova rede" e "Excluir". Tempo relativo ("há 1 h").
21. Excluir remove na hora com "Desfazer" por 6 s; se o servidor falhar, o item volta.
22. Sem conexão na abertura: "Não foi possível carregar o histórico" com "Tentar de novo".
23. Busca com rótulo, botão ✕, contagem de resultados e estado "nenhum resultado".

### Formulário
4. Erros aparecem ao sair do campo e somem ao corrigir; ao salvar com erro, o foco vai
   ao primeiro campo inválido.
5. Campos agrupados: Cliente → Rede principal → Roteador → Redes adicionais.
6. Bandas em controle segmentado: "Mesmo nome em 2.4 e 5 GHz" / "Nomes separados".
7. Barra de ações fixa no rodapé do formulário.
8. Enter salva.
9. "Limpar formulário" (ou "Nova rede") com "Desfazer"; some quando não há o que limpar.
10. "+ Adicionar · restam N" no título da seção; remover rede adicional tem "Desfazer".
12. Aviso quando a senha tem I, l, 1, O ou 0; no cartão, as senhas usam JetBrains Mono.
30. Acentuação corrigida em todas as mensagens (navegador e servidor).

### Prévia e saídas
11. Estado vazio da prévia em uma frase.
13. "Imprimir" como ação principal; PDF, Imagem ▾ (completa, só cartão, só QR) e Link.
14. Resumo das opções de impressão com "Alterar"; as opções ficam salvas no navegador.
15. **Ajustado:** sem seletor de qualidade; tudo sai em 4×. O link temporário só reduz
    a escala se passar do limite do servidor (pior caso medido: 4 redes, 2,75 MiB em 4×).
16. Abas na prévia (Principal, cada rede adicional, Todas) e zoom ao clicar.
17. Resultado do link: "Link copiado · expira hoje às HH:MM", aviso quando o formulário
    ou a impressão mudam depois do link, "Copiar de novo" e "Abrir".
29. Nomes de arquivo com o SSID (`WiFi-<ssid>.png`, `Cartao-…`, `QR-…`, `WiFi-<ssid>.pdf`).

### Layout e acessibilidade
24. Entre 601 e 1279 px: duas colunas e histórico em gaveta lateral.
25. Até 600 px: abas fixas Rede / Prévia / Histórico.
26. Cabeçalho compacto no celular (~56 px).
27. Foco visível, rádios acessíveis por teclado, interruptor com nome, campos Enterprise
    inertes quando recolhidos.
28. Tutorial em 5 passos com balão num canto que não cobre o destaque; botões (i) de ajuda.

### Correção encontrada durante a implementação
- O PDF guardava as imagens sem compressão (cerca de 100 MB em 3×, 170 MB em 4× com 4 redes).
  Agora usa compressão: cerca de 1 MB.

### Arquivos afetados:
- `index.html`, `app.js`, `style.css`, `tutorial.js`
- `api/networks.js`, `api/networks/[id].js` (acentos nas mensagens)

---

## Legenda de Status

| Status | Significado |
|---|---|
| Pendente | Aguardando aprovação |
| Aprovado | Aprovado, aguardando implementação |
| Em andamento | Sendo implementado |
| Concluído | Implementado e revisado |
| Reprovado | Não será implementado |
