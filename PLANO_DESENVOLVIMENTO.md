# Plano de Desenvolvimento - Hidratabel

## 1. Visão Geral do Projeto

### 1.1 Objetivo
Desenvolver o Hidratabel, um mapa colaborativo de pontos de água (bebedouros, chafarizes) em Belém-PA, com cadastro colaborativo e aprovação administrativa.

### 1.2 Escopo
- Mapa interativo com pontos de água
- Cadastro colaborativo de novos postos
- Sistema de aprovação administrativa
- Busca por bairro
- Geolocalização do usuário

## 2. Fases do Projeto

### Fase 1: Banco de Dados Supabase (1 sessão)
**Objetivos:**
- Criar projeto no Supabase
- Definir tabelas: postos e avaliacoes
- Configurar Row Level Security (RLS)
- Criar políticas de acesso

**Tabelas:**
- **postos:** id, nome, lat, lng, tipo, status, criado_em
- **avaliacoes:** id, posto_id, nota, comentario

**Entregáveis:**
- Projeto Supabase configurado
- Tabelas criadas
- Políticas RLS definidas
- SQL documentado

### Fase 2: Página Principal - Mapa + Busca (1-2 sessões)
**Objetivos:**
- Implementar mapa com Leaflet.js
- Buscar postos do Supabase
- Filtrar por bairro
- Geolocalização do usuário
- Cards informativos dos postos

**Arquivos:**
- index.html
- js/mapa.js
- js/supabase.js

**Entregáveis:**
- Mapa funcional com marcadores
- Busca por bairro
- Botão de localização
- Cards dos postos

### Fase 3: Formulário de Cadastro (1 sessão)
**Objetivos:**
- Criar formulário de cadastro
- Validação básica
- Envio para Supabase
- Status inicial: pendente

**Arquivos:**
- cadastro.html

**Campos:**
- Nome do posto
- Endereço
- Tipo (bebedouro/chafariz/outro)
- Foto opcional

**Entregáveis:**
- Formulário funcional
- Validação JS
- Integração com Supabase

### Fase 4: Autenticação e Painel Admin (1 sessão)
**Objetivos:**
- Login com Supabase Auth
- Painel administrativo
- Aprovação/rejeição de postos
- Mudança de status

**Arquivos:**
- login.html
- admin.html
- js/auth.js

**Entregáveis:**
- Sistema de login
- Painel admin funcional
- Aprovação de postos

### Fase 5: Design Responsivo (1 sessão)
**Objetivos:**
- CSS mobile-first
- Acessibilidade (WCAG)
- Paleta de cores (azul-água e branco)
- Layout responsivo

**Arquivos:**
- css/style.css

**Requisitos:**
- Fonte mínima 16px
- Contraste alto
- Botões ≥44px
- Flexbox

**Entregáveis:**
- Design responsivo
- Acessível
- Consistente

### Fase 6: Deploy e Testes (1 sessão)
**Objetivos:**
- Deploy gratuito (GitHub Pages/Netlify)
- Testes em celular real
- Testes com usuários
- Verificação sem GPS

**Entregáveis:**
- Aplicação publicada
- Testes realizados
- Feedback documentado

## 3. Stack Tecnológica Definitiva

### Frontend
- **HTML5:** Estrutura semântica
- **CSS3:** Estilização pura, mobile-first
- **JavaScript (ES6+):** Lógica sem frameworks
- **Leaflet.js:** Mapas via CDN
- **OpenStreetMap:** Dados de mapa gratuitos

### Backend
- **Supabase:** PostgreSQL gerenciado
- **Supabase Auth:** Autenticação pronta
- **REST API:** Automática via Supabase
- **Row Level Security:** Controle de acesso

### Infraestrutura
- **GitHub Pages:** Hosting gratuito
- **Netlify:** Alternativa de hosting
- **CDN:** Leaflet.js, Supabase SDK

### Por que essa stack?
- Sem frameworks: Código simples e legível
- Sem backend próprio: Supabase entrega API pronta
- Gratuito: Tudo sem custo
- Rápido: Entrega em 5-6 sessões
- Acessível: Fácil de manter e evoluir

## 4. Funcionalidades Principais

### 4.1 Mapa Interativo
- Visualização de postos de água
- Marcadores coloridos por tipo
- Zoom e navegação
- Centralização em Belém-PA

### 4.2 Busca e Filtros
- Busca por bairro
- Filtro por tipo (bebedouro/chafariz)
- "Usar minha localização"
- Listagem de postos próximos

### 4.3 Cadastro Colaborativo
- Formulário simples
- Validação client-side
- Envio para Supabase
- Status inicial: pendente

### 4.4 Painel Administrativo
- Login com email/senha
- Lista de postos pendentes
- Aprovação/rejeição
- Visualização de detalhes

### 4.5 Informações do Posto
- Nome e endereço
- Tipo de ponto
- Coordenadas
- Avaliações (futuro)

## 5. Cronograma Detalhado

| Sessão | Atividades | Arquivos | Tempo |
|--------|------------|----------|-------|
| 1 | Setup Supabase, tabelas, RLS | SQL no Supabase | 2-3h |
| 2 | Página principal, mapa Leaflet | index.html, js/mapa.js | 3-4h |
| 3 | Integração Supabase, busca | js/supabase.js | 2-3h |
| 4 | Formulário de cadastro | cadastro.html | 2-3h |
| 5 | Auth e painel admin | login.html, admin.html, js/auth.js | 3-4h |
| 6 | Design responsivo | css/style.css | 2-3h |
| 7 | Deploy e testes finais | - | 2-3h |

**Total estimado:** 5-6 sessões (16-23 horas)

## 6. Riscos e Mitigações

| Risco | Probabilidade | Impacto | Mitigação |
|-------|---------------|---------|-----------|
| Limitações do Supabase free | Baixa | Média | Monitorar uso, upgrade se necessário |
| Problemas com GPS | Média | Baixa | Busca manual por bairro como fallback |
| Leaflet CDN offline | Baixa | Baixa | CDN confiável, cache do navegador |
| RLS policies complexas | Média | Média | Testar políticas antes de produção |
| Design não responsivo | Baixa | Média | Testar em múltiplos dispositivos |

## 7. Métricas de Sucesso

- **Tempo de desenvolvimento:** 5-6 sessões
- **Custo:** R$ 0 (gratuito)
- **Performance:** <2s tempo de carregamento
- **Uptime:** 99.9% (GitHub Pages)
- **Acessibilidade:** WCAG AA
- **Mobile-first:** Funciona em qualquer dispositivo

## 8. Orçamento Estimado

### Recursos Humanos
- Desenvolvedor (estudante/júnior): 16-23h totais

### Infraestrutura
- GitHub Pages: R$ 0
- Supabase (plano free): R$ 0
- Leaflet.js CDN: R$ 0

**Total estimado:** R$ 0 (100% gratuito)

## 9. Estrutura de Arquivos

```
hidratabel/
├── index.html          ← mapa + busca (página principal)
├── cadastro.html       ← formulário de novo posto
├── admin.html          ← aprovação de postos (protegido)
├── login.html          ← autenticação Supabase Auth
├── css/
│   └── style.css       ← estilos globais
└── js/
    ├── supabase.js     ← conexão e funções do banco
    ├── mapa.js         ← lógica do Leaflet
    └── auth.js         ← login/logout
```

## 10. Próximos Passos

1. ✅ Aprovar plano de desenvolvimento
2. ⬜ Criar projeto no Supabase
3. ⬜ Definir tabelas e RLS policies
4. ⬜ Criar estrutura de arquivos
5. ⬜ Iniciar desenvolvimento do mapa

## 11. Como Usar Claude de Forma Precisa

**Regra de ouro:** Sempre incluir nos prompts:
1. Qual arquivo está sendo feito
2. URL/chave do Supabase
3. Nomes exatos das tabelas e colunas
4. O que a tela anterior já faz

**Exemplo de prompt preciso:**
> "Gere o arquivo js/mapa.js para o Leaflet. O Supabase tem tabela postos com colunas lat, lng, nome, tipo, status. Buscar só os aprovados e colocar marcadores azuis no mapa centrado em Belém-PA."

**Exemplo de prompt vago (evitar):**
> "Faz o mapa com os pontos de água."

## 12. Contato

**Desenvolvedor:** [Nome]
**Email:** [email]
**Projeto:** Hidratabel

---

*Documento versão 2.0 - Atualizado para stack HTML+CSS+JS+Supabase - Junho 2026*
