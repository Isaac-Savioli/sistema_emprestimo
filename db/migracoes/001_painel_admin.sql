-- Painel administrativo: login de administradores e estados dos equipamentos.
-- Pode ser executado mais de uma vez sem efeito colateral (IF NOT EXISTS).
-- Rodar com: npm run db:migrar

-- ---------------------------------------------------------------
-- Administradores
-- Não existe cadastro pela interface: admins são criados apenas
-- pelo script "npm run admin:criar", direto no servidor.
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS administradores (
    id           SERIAL PRIMARY KEY,
    nome         VARCHAR(80)  NOT NULL,
    email        VARCHAR(254) NOT NULL UNIQUE CHECK (email = LOWER(email)),
    -- formato: scrypt$N$r$p$salt$hash (ver src/lib/senha.ts)
    senha_hash   TEXT         NOT NULL,
    criado_em    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    ultimo_login TIMESTAMPTZ
);

-- Guardamos só o SHA-256 do token: quem ler o banco não consegue
-- reaproveitar uma sessão, porque o token em si só existe no cookie.
CREATE TABLE IF NOT EXISTS sessoes_admin (
    token_hash BYTEA       PRIMARY KEY,
    admin_id   INTEGER     NOT NULL REFERENCES administradores(id) ON DELETE CASCADE,
    criada_em  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expira_em  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessoes_admin_expira ON sessoes_admin (expira_em);

-- Tentativas de login que falharam, para bloquear força bruta.
-- Fica no banco (e não em memória) porque na Vercel cada requisição
-- pode cair numa instância diferente.
CREATE TABLE IF NOT EXISTS tentativas_login (
    id        BIGSERIAL   PRIMARY KEY,
    chave     TEXT        NOT NULL,
    criada_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tentativas_login_chave ON tentativas_login (chave, criada_em);

-- ---------------------------------------------------------------
-- Estados dos equipamentos ("Em manutenção", "São Rockets", ...)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS estados_equipamento (
    id                  SERIAL PRIMARY KEY,
    nome                VARCHAR(40)  NOT NULL,
    descricao           VARCHAR(200) NOT NULL DEFAULT '',
    cor                 VARCHAR(10)  NOT NULL DEFAULT 'cinza'
        CHECK (cor IN ('cinza', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'roxo')),
    -- true: o equipamento some da lista de empréstimo enquanto estiver neste estado
    bloqueia_emprestimo BOOLEAN      NOT NULL DEFAULT TRUE,
    criado_em           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_estados_equipamento_nome ON estados_equipamento (LOWER(nome));

-- Sem estado (NULL) = equipamento normal, disponível para empréstimo.
-- Ao excluir um estado, os equipamentos voltam a ficar sem estado.
ALTER TABLE notebooks ADD COLUMN IF NOT EXISTS estado_id INTEGER
    REFERENCES estados_equipamento(id) ON DELETE SET NULL;
ALTER TABLE celulares ADD COLUMN IF NOT EXISTS estado_id INTEGER
    REFERENCES estados_equipamento(id) ON DELETE SET NULL;

-- Estados iniciais sugeridos (só entram se ainda não existirem).
INSERT INTO estados_equipamento (nome, descricao, cor, bloqueia_emprestimo)
VALUES
    ('Em manutenção', 'Com defeito ou em conserto. Não pode ser emprestado.', 'laranja', TRUE),
    ('São Rockets', 'Reservado para a equipe de robótica.', 'azul', TRUE)
ON CONFLICT DO NOTHING;
