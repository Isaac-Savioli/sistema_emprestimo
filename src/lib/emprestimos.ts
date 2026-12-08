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

// Nomes de tabela não podem ir como parâmetro ($1) no SQL; por isso só
// entram na consulta valores fixos deste mapa, nunca texto do usuário.
export const TABELAS: Record<TipoEquipamento, { equipamentos: string; tabela: string; coluna: string }> = {
    notebook: { equipamentos: "notebooks", tabela: "emprestimo_notebooks", coluna: "notebook_id" },
    celular: { equipamentos: "celulares", tabela: "emprestimo_celulares", coluna: "celular_id" },
};

/** Maior valor de uma coluna INTEGER do Postgres. */
export const ID_MAXIMO = 2_147_483_647;

/** Id inteiro positivo dentro do limite do banco (ou false). */
export function idValido(valor: unknown): valor is number {
    return Number.isInteger(valor) && (valor as number) > 0 && (valor as number) <= ID_MAXIMO;
}

/**
 * Converte o id vindo da URL em inteiro positivo (ou null se inválido).
 * Aceita só dígitos: "1e3", "0x10", " 5" e ids gigantes viram 404 em vez de erro 500.
 */
export function paraId(valor: string): number | null {
    if (!/^\d{1,10}$/.test(valor)) return null;
    const id = Number(valor);
    return idValido(id) ? id : null;
}

/** O equipamento escolhido está num estado que bloqueia empréstimo (ex.: manutenção). */
export class EquipamentoBloqueadoError extends Error {}

export async function listarEquipamentos(): Promise<EquipamentosPorTipo> {
    const { rows } = await db.query<
        EquipamentoDisponivel & { tipo: TipoEquipamento; bloqueado: boolean }
    >(`
        SELECT 'notebook' AS tipo, n.id, n.numero, s.nome AS estado,
               COALESCE(s.bloqueia_emprestimo, FALSE) AS bloqueado,
               EXISTS (
                   SELECT 1 FROM emprestimo_notebooks en
                   WHERE en.notebook_id = n.id AND en.devolvido_em IS NULL
               ) AS emprestado
        FROM notebooks n
        LEFT JOIN estados_equipamento s ON s.id = n.estado_id
        UNION ALL
        SELECT 'celular', c.id, c.numero, s.nome,
               COALESCE(s.bloqueia_emprestimo, FALSE),
               EXISTS (
                   SELECT 1 FROM emprestimo_celulares ec
                   WHERE ec.celular_id = c.id AND ec.devolvido_em IS NULL
               )
        FROM celulares c
        LEFT JOIN estados_equipamento s ON s.id = c.estado_id
        ORDER BY tipo DESC, id
    `);

    const resultado: EquipamentosPorTipo = { notebook: [], celular: [] };
    for (const { tipo, bloqueado, ...equipamento } of rows) {
        resultado[tipo].push({ ...equipamento, disponivel: !equipamento.emprestado && !bloqueado });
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
 * Se algum estiver num estado que bloqueia (ex.: manutenção), nada é
 * gravado e é lançado EquipamentoBloqueadoError — a checagem é feita aqui
 * no servidor, então não adianta forçar o id pela API.
 */
export async function registrarEmprestimo(dados: {
    professor: string;
    data: string;
    tipo: TipoEquipamento;
    equipamentos: number[];
}): Promise<number> {
    const { equipamentos, tabela, coluna } = TABELAS[dados.tipo];

    const { rows } = await db.query<{ id: number }>(
        `
        WITH bloqueado AS (
            SELECT EXISTS (
                SELECT 1 FROM ${equipamentos} e
                JOIN estados_equipamento s ON s.id = e.estado_id
                WHERE e.id = ANY($4::int[]) AND s.bloqueia_emprestimo
            ) AS sim
        ), novo AS (
            INSERT INTO emprestimos (professor, data_emprestimo, tipo_emprestimo)
            SELECT $1, $2, $3 FROM bloqueado WHERE NOT bloqueado.sim
            RETURNING id
        ), itens AS (
            INSERT INTO ${tabela} (emprestimo_id, ${coluna})
            SELECT novo.id, item FROM novo, UNNEST($4::int[]) AS item
        )
        SELECT id FROM novo
        `,
        [dados.professor, dados.data, dados.tipo, dados.equipamentos]
    );

    if (rows.length === 0) throw new EquipamentoBloqueadoError();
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
