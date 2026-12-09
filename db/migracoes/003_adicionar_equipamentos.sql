-- Adicionar equipamentos a um empréstimo que ainda está em andamento.
-- Pode ser executado mais de uma vez sem efeito colateral (IF NOT EXISTS).
-- Rodar com: npm run db:migrar
--
-- O item adicionado é só mais uma linha do empréstimo; adicionado_em guarda
-- quando ele entrou, para o histórico mostrar "Notebook 10 adicionado em
-- 10/12/2026 14:05". Fica NULL nos itens do empréstimo original e nos que
-- entraram por troca (esses já têm no_lugar_de_item).
-- Mesmo tipo de devolvido_em (timestamp sem fuso, preenchido com NOW()).

ALTER TABLE emprestimo_notebooks ADD COLUMN IF NOT EXISTS adicionado_em TIMESTAMP;
ALTER TABLE emprestimo_celulares ADD COLUMN IF NOT EXISTS adicionado_em TIMESTAMP;
