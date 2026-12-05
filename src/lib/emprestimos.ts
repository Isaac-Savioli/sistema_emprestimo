import { db } from "@/lib/db";
import type {
    Emprestimo,
    EquipamentoDisponivel,
    EquipamentosPorTipo,
    TipoEquipamento,
} from "@/lib/tipos";

// Consultas do sistema em um só lugar, usadas tanto pelas páginas
// (renderizadas no servidor) quanto pelas rotas de API.
//
// Cada operação é UMA única instrução SQL: no Neon cada ida e volta ao banco
// custa latência de rede, então evitar BEGIN/SELECT/UPDATE/COMMIT separados
// deixa empréstimo e devolução bem mais rápidos (e uma instrução já é atômica).

const TABELAS: Record<TipoEquipamento, { tabela: string; coluna: string }> = {
    notebook: { tabela: "emprestimo_notebooks", coluna: "notebook_id" },
    celular: { tabela: "emprestimo_celulares", coluna: "celular_id" },
};

/** Converte o id vindo da URL em inteiro positivo (ou null se inválido). */
export function paraId(valor: string): number | null {
    const id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
}

export async function listarEquipamentos(): Promise<EquipamentosPorTipo> {
    const { rows } = await db.query<EquipamentoDisponivel & { tipo: TipoEquipamento }>(`
        SELECT 'notebook' AS tipo, n.id, n.numero,
               NOT EXISTS (
                   SELECT 1 FROM emprestimo_notebooks en
                   WHERE en.notebook_id = n.id AND en.devolvido_em IS NULL
               ) AS disponivel
        FROM notebooks n
        UNION ALL
        SELECT 'celular', c.id, c.numero,
               NOT EXISTS (
                   SELECT 1 FROM emprestimo_celulares ec
                   WHERE ec.celular_id = c.id AND ec.devolvido_em IS NULL
               )
        FROM celulares c
        ORDER BY tipo DESC, id
    `);

    const resultado: EquipamentosPorTipo = { notebook: [], celular: [] };
    for (const { tipo, ...equipamento } of rows) {
        resultado[tipo].push(equipamento);
    }
    return resultado;
}

/** Nomes já usados, para sugerir no campo "professor" e evitar grafias diferentes. */
export async function listarProfessores(): Promise<string[]> {
    const { rows } = await db.query<{ professor: string }>(`
        SELECT professor
        FROM (
            SELECT DISTINCT ON (LOWER(professor)) professor, id
            FROM emprestimos
            ORDER BY LOWER(professor), id DESC
        ) t
        ORDER BY professor
        LIMIT 300
    `);
    return rows.map((linha) => linha.professor);
}

type FiltroEmprestimos = { apenasAtivos?: boolean; id?: number };

async function consultarEmprestimos({ apenasAtivos, id }: FiltroEmprestimos = {}) {
    const { rows } = await db.query<Omit<Emprestimo, "devolvido_em"> & { devolvido_em: Date | null }>(
        `
        WITH itens AS (
            SELECT en.emprestimo_id, n.id, n.numero, en.devolvido_em
            FROM emprestimo_notebooks en
            JOIN notebooks n ON n.id = en.notebook_id
            UNION ALL
            SELECT ec.emprestimo_id, c.id, c.numero, ec.devolvido_em
            FROM emprestimo_celulares ec
            JOIN celulares c ON c.id = ec.celular_id
        )
        SELECT
            e.id,
            e.professor,
            e.data_emprestimo::text AS data_emprestimo,
            e.tipo_emprestimo,
            BOOL_AND(i.devolvido_em IS NOT NULL) AS devolvido,
            -- a coluna é "timestamp" sem fuso; ::timestamptz garante o instante correto
            MAX(i.devolvido_em)::timestamptz AS devolvido_em,
            JSON_AGG(JSON_BUILD_OBJECT('id', i.id, 'numero', i.numero) ORDER BY i.id) AS equipamentos
        FROM emprestimos e
        JOIN itens i ON i.emprestimo_id = e.id
        WHERE ($1::int IS NULL OR e.id = $1)
        GROUP BY e.id
        HAVING NOT $2::boolean OR BOOL_OR(i.devolvido_em IS NULL)
        ORDER BY e.id DESC
        `,
        [id ?? null, apenasAtivos ?? false]
    );

    return rows.map((linha) => ({
        ...linha,
        devolvido_em: linha.devolvido_em ? linha.devolvido_em.toISOString() : null,
    }));
}

export function listarEmprestimosAtivos(): Promise<Emprestimo[]> {
    return consultarEmprestimos({ apenasAtivos: true });
}

export function listarHistorico(): Promise<Emprestimo[]> {
    return consultarEmprestimos();
}

export async function buscarEmprestimo(id: number): Promise<Emprestimo | null> {
    const [emprestimo] = await consultarEmprestimos({ id });
    return emprestimo ?? null;
}

/**
 * Cria o empréstimo e seus itens numa única instrução (atômica).
 * Se algum equipamento já estiver emprestado, o índice único parcial
 * do banco (idx_*_emprestimo_ativo) recusa com o código 23505.
 */
export async function registrarEmprestimo(dados: {
    professor: string;
    data: string;
    tipo: TipoEquipamento;
    equipamentos: number[];
}): Promise<number> {
    const { tabela, coluna } = TABELAS[dados.tipo];

    const { rows } = await db.query<{ id: number }>(
        `
        WITH novo AS (
            INSERT INTO emprestimos (professor, data_emprestimo, tipo_emprestimo)
            VALUES ($1, $2, $3)
            RETURNING id
        ), itens AS (
            INSERT INTO ${tabela} (emprestimo_id, ${coluna})
            SELECT novo.id, item FROM novo, UNNEST($4::int[]) AS item
        )
        SELECT id FROM novo
        `,
        [dados.professor, dados.data, dados.tipo, dados.equipamentos]
    );

    return rows[0].id;
}

export type ResultadoDevolucao = "ok" | "nao-encontrado" | "ja-devolvido";

export async function devolverEmprestimo(id: number): Promise<ResultadoDevolucao> {
    const { rows } = await db.query<{ existe: boolean; devolvidos: number }>(
        `
        WITH n AS (
            UPDATE emprestimo_notebooks SET devolvido_em = NOW()
            WHERE emprestimo_id = $1 AND devolvido_em IS NULL
            RETURNING 1
        ), c AS (
            UPDATE emprestimo_celulares SET devolvido_em = NOW()
            WHERE emprestimo_id = $1 AND devolvido_em IS NULL
            RETURNING 1
        )
        SELECT
            EXISTS (SELECT 1 FROM emprestimos WHERE id = $1) AS existe,
            ((SELECT COUNT(*) FROM n) + (SELECT COUNT(*) FROM c))::int AS devolvidos
        `,
        [id]
    );

    const { existe, devolvidos } = rows[0];
    if (!existe) return "nao-encontrado";
    return devolvidos > 0 ? "ok" : "ja-devolvido";
}

/** Remove o empréstimo; os itens saem junto por ON DELETE CASCADE. */
export async function excluirEmprestimo(id: number): Promise<boolean> {
    const { rowCount } = await db.query("DELETE FROM emprestimos WHERE id = $1", [id]);
    return (rowCount ?? 0) > 0;
}

/** Código de erro do Postgres (ex.: 23505 = violação de unicidade). */
export function codigoErroBanco(erro: unknown): string | undefined {
    return typeof erro === "object" && erro !== null && "code" in erro
        ? String((erro as { code: unknown }).code)
        : undefined;
}
