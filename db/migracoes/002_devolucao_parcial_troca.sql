-- Devolução parcial e troca de equipamentos num empréstimo já feito.
-- Pode ser executado mais de uma vez sem efeito colateral (IF NOT EXISTS).
-- Rodar com: npm run db:migrar
--
-- Cada item do empréstimo já tem seu próprio devolvido_em, então devolver
-- só um notebook é apenas preencher devolvido_em daquele item.
--
-- Na troca, o item que sai recebe devolvido_em = momento da troca, e o que
-- entra é uma nova linha do mesmo empréstimo com no_lugar_de_item = id da
-- LINHA que ele substituiu. O vínculo é entre linhas (e não entre números
-- de equipamento) porque o mesmo equipamento pode sair e voltar no mesmo
-- empréstimo: "Notebook 5 trocado pelo 12; depois 12 trocado pelo 5 de
-- novo" (ex.: o 5 voltou só para carregar a bateria).

ALTER TABLE emprestimo_notebooks ADD COLUMN IF NOT EXISTS no_lugar_de_item INTEGER
    REFERENCES emprestimo_notebooks(id);
ALTER TABLE emprestimo_celulares ADD COLUMN IF NOT EXISTS no_lugar_de_item INTEGER
    REFERENCES emprestimo_celulares(id);

-- Cada item só pode ser substituído uma vez.
CREATE UNIQUE INDEX IF NOT EXISTS idx_emprestimo_notebooks_no_lugar_de
    ON emprestimo_notebooks (no_lugar_de_item);
CREATE UNIQUE INDEX IF NOT EXISTS idx_emprestimo_celulares_no_lugar_de
    ON emprestimo_celulares (no_lugar_de_item);

-- A primeira versão desta migração guardava, no item que saiu, o id do
-- EQUIPAMENTO que entrou (substituido_por). Converte essas trocas para o
-- formato novo e remove a coluna antiga. Naquela versão um equipamento não
-- podia se repetir no mesmo empréstimo, então a correspondência é única.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'emprestimo_notebooks'
          AND column_name = 'substituido_por'
    ) THEN
        UPDATE emprestimo_notebooks novo
        SET no_lugar_de_item = antigo.id
        FROM emprestimo_notebooks antigo
        WHERE antigo.emprestimo_id = novo.emprestimo_id
          AND antigo.substituido_por = novo.notebook_id
          AND novo.no_lugar_de_item IS NULL;

        ALTER TABLE emprestimo_notebooks DROP COLUMN substituido_por;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'emprestimo_celulares'
          AND column_name = 'substituido_por'
    ) THEN
        UPDATE emprestimo_celulares novo
        SET no_lugar_de_item = antigo.id
        FROM emprestimo_celulares antigo
        WHERE antigo.emprestimo_id = novo.emprestimo_id
          AND antigo.substituido_por = novo.celular_id
          AND novo.no_lugar_de_item IS NULL;

        ALTER TABLE emprestimo_celulares DROP COLUMN substituido_por;
    END IF;
END
$$;
