# Hidratabel - Mapa de Pontos de Água

Mapa colaborativo de pontos de água (bebedouros, chafarizes) em Belém-PA, desenvolvido com HTML, CSS, JavaScript puro e Supabase.

## 📋 Estrutura do Projeto

```
hidratabel/
├── index.html          ← página inicial (apresentação e estatísticas)
├── mapa.html           ← mapa interativo, filtros e alerta de calor
├── cadastro.html       ← formulário + seletor de coordenadas no mapa
├── admin.html          ← aprovação de postos (protegido)
├── login.html          ← autenticação Supabase Auth
├── css/
│   └── style.css       ← estilos globais
├── js/
│   ├── supabase.js     ← conexão, helpers e funções do banco
│   ├── home.js         ← estatísticas da página inicial
│   ├── mapa-full.js    ← lógica do mapa Leaflet, filtros e Open-Meteo
│   ├── cadastro.js     ← formulário + minimapa de cadastro
│   ├── auth.js         ← login/logout e guarda do painel admin
│   └── admin.js        ← painel administrativo
└── README.md           ← este arquivo
```

## 🚀 Configuração do Supabase

### 1. Criar conta no Supabase

1. Acesse [https://supabase.com](https://supabase.com)
2. Crie uma conta gratuita
3. Clique em "New Project"

### 2. Criar o projeto

1. **Nome do projeto:** `hidratabel`
2. **Database Password:** Escolha uma senha segura (anote!)
3. **Region:** Escolha a mais próxima (Sul América)
4. Clique em "Create new project"

### 3. Criar as tabelas

Após o projeto ser criado (demora cerca de 2 minutos):

1. Vá em **Table Editor** no menu lateral
2. Clique em "Create a new table"
3. Nome da tabela: `postos`

#### Tabela `postos`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | int8 | Primary Key (auto-increment) |
| nome | text | Nome do posto |
| endereco | text | Endereço completo |
| bairro | text | Bairro |
| tipo | text | bebedouro/chafariz/outro |
| lat | float8 | Latitude |
| lng | float8 | Longitude |
| observacao | text | Observações (opcional) |
| acessibilidade | text[] | Lista de adaptações de acessibilidade |
| horario_abertura | time | Horário de abertura (opcional) |
| horario_fechamento | time | Horário de fechamento (opcional) |
| status | text | pendente/aprovado/rejeitado |
| criado_em | timestamptz | Data de criação |

**Configurações:**
- Marque `id` como Primary Key
- Em `criado_em`, marque como "Default Value" = `now()`

### 4. Configurar Row Level Security (RLS)

1. Vá em **Authentication** → **Policies**
2. Clique em "Enable RLS"
3. Crie uma nova política para a tabela `postos`:

**Política de Leitura Pública (Aprovados):**
- **Policy Name:** `Leitura Publica Aprovados`
- **Allowed Operation:** `SELECT`
- **Target Roles:** `anon`
- **USING expression:** `status = 'aprovado'`

**Política de Leitura Administrativa:**
- **Policy Name:** `Leitura Admin`
- **Allowed Operation:** `SELECT`
- **Target Roles:** `authenticated`
- **USING expression:** `auth.role() = 'authenticated'`

**Política de Inserção Pública (Somente Pendente):**
- **Policy Name:** `Insercao Publica Pendente`
- **Allowed Operation:** `INSERT`
- **Target Roles:** `anon`, `authenticated`
- **WITH CHECK expression:** `status = 'pendente'`

**Política de Atualização (Admin):**
- **Policy Name:** `Atualizacao Admin`
- **Allowed Operation:** `UPDATE`
- **Target Roles:** `authenticated`
- **USING expression:** `auth.role() = 'authenticated'`
- **WITH CHECK expression:** `status IN ('pendente', 'aprovado', 'rejeitado')`

### 5. Obter credenciais

1. Vá em **Settings** → **API**
2. Copie:
   - **Project URL** (algo como `https://xyz.supabase.co`)
   - **anon/public key** (chave longa que começa com `eyJ...`)

### 6. Configurar o arquivo js/supabase.js

Abra o arquivo `js/supabase.js` e substitua:

```javascript
const SUPABASE_URL = 'SUA_URL_DO_SUPABASE_AQUI';
const SUPABASE_KEY = 'SUA_CHAVE_ANONIMA_DO_SUPABASE_AQUI';
```

Por suas credenciais reais:

```javascript
const SUPABASE_URL = 'https://seu-projeto.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
```

### 7. Criar usuário admin

1. Vá em **Authentication** → **Users**
2. Clique em "Add user"
3. Email: seu email de admin
4. Senha: escolha uma senha
5. Clique em "Send invite" ou "Create user"

**Importante:** Este usuário será o administrador que aprova os postos.

## 🧪 Testar Localmente

### Opção 1: Abrir diretamente no navegador

1. Abra o arquivo `index.html` diretamente no navegador
2. O mapa deve aparecer centralizado em Belém-PA

### Opção 2: Usar um servidor local (recomendado)

Se tiver Python instalado:

```bash
# Python 3
python -m http.server 8000

# Python 2
python -m SimpleHTTPServer 8000
```

Depois acesse: `http://localhost:8000`

## 📱 Publicar Online

### GitHub Pages (Gratuito)

1. Crie um repositório no GitHub
2. Faça upload dos arquivos
3. Vá em **Settings** → **Pages**
4. Em "Source", selecione `main` branch
5. Seu site estará em `https://seu-usuario.github.io/hidratabel`

### Netlify (Gratuito)

1. Acesse [https://netlify.com](https://netlify.com)
2. Arraste a pasta `hidratabel` para o dashboard
3. Pronto! Site publicado automaticamente

## 🎯 Como Usar

### Para Usuários

1. **Ver Mapa:** Acesse a página principal
2. **Buscar:** Digite o nome do bairro
3. **Filtrar:** Selecione bebedouro ou chafariz
4. **Localização:** Clique em "Minha Localização"
5. **Cadastrar:** Preencha o formulário com dados de um novo posto

### Para Administrador

1. **Fazer Login:** Acesse a página Admin e faça login
2. **Aprovar Postos:** Veja a lista de postos pendentes
3. **Aprovar/Rejeitar:** Clique nos botões para aprovar ou rejeitar
4. **Postos aprovados** aparecem automaticamente no mapa

## 🔧 Personalização

### Mudar a cidade padrão

No arquivo `js/mapa-full.js`, altere as coordenadas:

```javascript
const BELEM_LAT = -1.4558;  // Latitude da sua cidade
const BELEM_LNG = -48.4902; // Longitude da sua cidade
```

### Mudar cores dos marcadores

No arquivo `js/mapa-full.js`, função `getCorPorTipo()`:

```javascript
function getCorPorTipo(tipo) {
    switch(tipo) {
        case 'bebedouro':
            return '#0066cc';  // Azul
        case 'chafariz':
            return '#28a745';  // Verde
        default:
            return '#6c757d';  // Cinza
    }
}
```

## 📝 SQL para Criar Tabela (Alternativa)

Se preferir criar a tabela via SQL Editor:

```sql
CREATE TABLE postos (
    id BIGSERIAL PRIMARY KEY,
    nome TEXT NOT NULL,
    endereco TEXT NOT NULL,
    bairro TEXT NOT NULL,
    tipo TEXT NOT NULL,
    lat FLOAT8 NOT NULL,
    lng FLOAT8 NOT NULL,
    observacao TEXT,
    acessibilidade TEXT[] DEFAULT '{}',
    horario_abertura TIME,
    horario_fechamento TIME,
    status TEXT DEFAULT 'pendente',
    criado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Caso a tabela já exista sem as colunas de acessibilidade e horário:
ALTER TABLE postos
    ADD COLUMN IF NOT EXISTS acessibilidade TEXT[] DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS horario_abertura TIME,
    ADD COLUMN IF NOT EXISTS horario_fechamento TIME;

-- Habilitar RLS
ALTER TABLE postos ENABLE ROW LEVEL SECURITY;

-- Política de leitura pública (apenas postos aprovados)
CREATE POLICY "Leitura Publica Aprovados" ON postos
    FOR SELECT TO anon
    USING (status = 'aprovado');

-- Política de leitura administrativa (todos os postos)
CREATE POLICY "Leitura Admin" ON postos
    FOR SELECT TO authenticated
    USING (auth.role() = 'authenticated');

-- Política de inserção pública (força status inicial pendente)
CREATE POLICY "Insercao Publica Pendente" ON postos
    FOR INSERT TO anon, authenticated
    WITH CHECK (status = 'pendente');

-- Política de atualização (autenticados)
-- Dica: caso crie usuários comuns além de admins no futuro, restrinja com:
-- auth.jwt() ->> 'email' = 'seu-admin@email.com'
CREATE POLICY "Atualizacao Admin" ON postos
    FOR UPDATE TO authenticated
    USING (auth.role() = 'authenticated')
    WITH CHECK (status IN ('pendente', 'aprovado', 'rejeitado'));
```

## ⚠️ Importante

- **Não compartilhe a `service_role key`** - use apenas a `anon key`
- **Configure RLS corretamente** para proteger seus dados
- **Teste localmente antes de publicar**
- **Mantenha suas credenciais seguras**

## 🐛 Solução de Problemas

### Mapa não aparece
- Verifique se as coordenadas estão corretas
- Confirme que o Leaflet CDN está carregando
- Abra o console do navegador (F12) para ver erros

### Erro de conexão com Supabase
- Verifique se `SUPABASE_URL` e `SUPABASE_KEY` estão corretos
- Confirme que as políticas RLS estão configuradas
- Verifique se a tabela `postos` existe

### Login não funciona
- Verifique se o usuário admin foi criado no Supabase
- Confirme que Auth está habilitado no projeto
- Verifique o email e senha

## 📄 Licença

Este projeto é gratuito e open source.

## 🤝 Contribuições

Sinta-se à vontade para sugerir melhorias e reportar problemas!

---

**Desenvolvido com ❤️ para a comunidade de Belém-PA**
