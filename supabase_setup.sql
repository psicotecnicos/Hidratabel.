-- ============================================================================
-- HidrataBel — Setup completo do banco de dados no Supabase
-- Cole e execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Extensão para geração de UUIDs
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Tabela de perfis de usuário (com controle de role: 'user' | 'admin')
CREATE TABLE IF NOT EXISTS public.perfis (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nome text,
    email text,
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    criado_em timestamptz NOT NULL DEFAULT now()
);

-- 3. Tabela principal de pontos de água potável
CREATE TABLE IF NOT EXISTS public.postos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nome text NOT NULL,
    endereco text NOT NULL,
    bairro text NOT NULL,
    tipo text NOT NULL,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    observacao text,
    acessibilidade text[] NOT NULL DEFAULT '{}',
    horario_abertura text,
    horario_fechamento text,
    status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'rejeitado')),
    user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    criado_em timestamptz NOT NULL DEFAULT now()
);

-- Garantir colunas em projetos já existentes
ALTER TABLE public.postos
    ADD COLUMN IF NOT EXISTS acessibilidade text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS horario_abertura text,
    ADD COLUMN IF NOT EXISTS horario_fechamento text,
    ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- 4. Índices de performance
CREATE INDEX IF NOT EXISTS idx_postos_status_criado_em
    ON public.postos (status, criado_em DESC);

CREATE INDEX IF NOT EXISTS idx_postos_user_id
    ON public.postos (user_id);

CREATE INDEX IF NOT EXISTS idx_postos_tipo
    ON public.postos (tipo);

-- 5. Função auxiliar para verificar se o usuário logado é administrador
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.perfis
        WHERE id = auth.uid()
          AND role = 'admin'
    );
$$;

-- 6. Trigger automática ao criar usuário no Supabase Auth:
--    - luisfilocreao@gmail.com recebe role = 'admin'
--    - qualquer outro e-mail recebe role = 'user'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    atribuir_role text;
BEGIN
    IF lower(coalesce(new.email, '')) = 'luisfilocreao@gmail.com' THEN
        atribuir_role := 'admin';
    ELSE
        atribuir_role := 'user';
    END IF;

    INSERT INTO public.perfis (id, nome, email, role)
    VALUES (
        new.id,
        coalesce(new.raw_user_meta_data ->> 'nome', split_part(coalesce(new.email, ''), '@', 1)),
        new.email,
        atribuir_role
    )
    ON CONFLICT (id) DO UPDATE
    SET
        nome = coalesce(EXCLUDED.nome, public.perfis.nome),
        email = coalesce(EXCLUDED.email, public.perfis.email),
        role = CASE
            WHEN lower(coalesce(EXCLUDED.email, '')) = 'luisfilocreao@gmail.com' THEN 'admin'
            ELSE public.perfis.role
        END;

    RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 7. Sincronizar usuários já existentes em auth.users (caso algum já tenha sido criado)
INSERT INTO public.perfis (id, nome, email, role)
SELECT
    id,
    coalesce(raw_user_meta_data ->> 'nome', split_part(coalesce(email, ''), '@', 1)),
    email,
    CASE
        WHEN lower(coalesce(email, '')) = 'luisfilocreao@gmail.com' THEN 'admin'
        ELSE 'user'
    END
FROM auth.users
ON CONFLICT (id) DO UPDATE
SET
    email = EXCLUDED.email,
    role = CASE
        WHEN lower(coalesce(EXCLUDED.email, '')) = 'luisfilocreao@gmail.com' THEN 'admin'
        ELSE public.perfis.role
    END;

-- 8. Ativar Row Level Security (RLS)
ALTER TABLE public.perfis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postos ENABLE ROW LEVEL SECURITY;

-- 9. Políticas RLS para public.perfis
DROP POLICY IF EXISTS "Usuario le proprio perfil ou admin le todos" ON public.perfis;
CREATE POLICY "Usuario le proprio perfil ou admin le todos"
    ON public.perfis
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Apenas admins atualizam perfis" ON public.perfis;
CREATE POLICY "Apenas admins atualizam perfis"
    ON public.perfis
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- 10. Políticas RLS para public.postos
DROP POLICY IF EXISTS "Leitura publica de postos aprovados" ON public.postos;
CREATE POLICY "Leitura publica de postos aprovados"
    ON public.postos
    FOR SELECT
    TO anon, authenticated
    USING (status = 'aprovado');

DROP POLICY IF EXISTS "Usuario ve proprios envios" ON public.postos;
CREATE POLICY "Usuario ve proprios envios"
    ON public.postos
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins leem todos os postos" ON public.postos;
CREATE POLICY "Admins leem todos os postos"
    ON public.postos
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Envio colaborativo de postos pendentes" ON public.postos;
CREATE POLICY "Envio colaborativo de postos pendentes"
    ON public.postos
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (
        status = 'pendente'
        AND (user_id IS NULL OR user_id = auth.uid())
    );

DROP POLICY IF EXISTS "Apenas admins moderam postos" ON public.postos;
CREATE POLICY "Apenas admins moderam postos"
    ON public.postos
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Apenas admins excluem postos" ON public.postos;
CREATE POLICY "Apenas admins excluem postos"
    ON public.postos
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- 11. Permissões de tabela (GRANT) para as roles do Supabase (RLS continua controlando o acesso por linha)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.postos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.postos TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.perfis TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
