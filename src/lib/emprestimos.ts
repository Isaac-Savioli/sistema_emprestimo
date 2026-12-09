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

/**
 * Itens de todos os empréstimos (notebooks e celulares), já com as trocas.
 * Usado como CTE: `WITH itens AS (${SQL_ITENS}) ...`. Colunas:
 * emprestimo_id, item_id (a linha), id (o equipamento), numero, tipo,
 * devolvido_em, adicionado_em (só nos itens adicionados depois), entrou_em
 * (quando foi com o professor, se não foi no empréstimo original: hora da
 * adição ou da troca), trocado_por e no_lugar_de (números dos equipamentos).
 *
 * As trocas ligam linhas, não equipamentos (no_lugar_de_item aponta para a
 * linha substituída), porque o mesmo equipamento pode sair e voltar no
 * mesmo empréstimo. O índice único em no_lugar_de_item garante no máximo
 * um "novo" por linha, então os LEFT JOINs não duplicam itens.
 */
export const SQL_ITENS = `
    SELECT en.emprestimo_id, en.id AS item_id, n.id, n.numero, 'notebook' AS tipo,
           en.devolvido_em, en.adicionado_em,
           COALESCE(en.adicionado_em, antigo.devolvido_em) AS entrou_em,
           novo_eq.numero AS trocado_por, antigo_eq.numero AS no_lugar_de
    FROM emprestimo_notebooks en
    JOIN notebooks n ON n.id = en.notebook_id
    LEFT JOIN emprestimo_notebooks novo ON novo.no_lugar_de_item = en.id
    LEFT JOIN notebooks novo_eq ON novo_eq.id = novo.notebook_id
    LEFT JOIN emprestimo_notebooks antigo ON antigo.id = en.no_lugar_de_item
    LEFT JOIN notebooks antigo_eq ON antigo_eq.id = antigo.notebook_id
    UNION ALL
    SELECT ec.emprestimo_id, ec.id, c.id, c.numero, 'celular',
           ec.devolvido_em, ec.adicionado_em,
           COALESCE(ec.adicionado_em, antigo.devolvido_em),
           novo_eq.numero, antigo_eq.numero
    FROM emprestimo_celulares ec
    JOIN celulares c ON c.id = ec.celular_id
    LEFT JOIN emprestimo_celulares novo ON novo.no_lugar_de_item = ec.id
    LEFT JOIN celulares novo_eq ON novo_eq.id = novo.celular_id
    LEFT JOIN emprestimo_celulares antigo ON antigo.id = ec.no_lugar_de_item
    LEFT JOIN celulares antigo_eq ON antigo_eq.id = antigo.celular_id
`;

type FiltroEmprestimos = { apenasAtivos?: boolean; id?: number };

async function consultarEmprestimos({ apenasAtivos, id }: FiltroEmprestimos = {}) {
    const { rows } = await db.query<Omit<Emprestimo, "devolvido_em"> & { devolvido_em: Date | null }>(
        `
        WITH itens AS (${SQL_ITENS})
        SELECT
            e.id,
            e.professor,
            e.data_emprestimo::text AS data_emprestimo,
            e.tipo_emprestimo,
            BOOL_AND(i.devolvido_em IS NOT NULL) AS devolvido,
            -- a coluna é "timestamp" sem fuso; ::timestamptz garante o instante correto
            MAX(i.devolvido_em)::timestamptz AS devolvido_em,
            JSON_AGG(
                JSON_BUILD_OBJECT(
                    'item_id', i.item_id,
                    'id', i.id,
                    'numero', i.numero,
                    -- timestamptz vira texto ISO com fuso no JSON
                    'devolvido_em', i.devolvido_em::timestamptz,
                    'adicionado_em', i.adicionado_em::timestamptz,
                    'trocado_por', i.trocado_por,
                    'no_lugar_de', i.no_lugar_de
                )
                ORDER BY i.id, i.item_id
            ) AS equipamentos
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

/**
 * "Versão" do histórico: um texto barato de calcular que muda sempre que
 * algo muda (empréstimo novo ou excluído, devolução, troca, adição).
 * A página do histórico consulta isto de tempos em tempos e só busca a
 * lista inteira quando a versão muda.
 *
 * Toda alteração cria/remove linhas (contagens e maior id) ou preenche
 * devolvido_em com NOW() (quantidade de devolvidos e o maior horário).
 */
export async function versaoHistorico(): Promise<string> {
    const { rows } = await db.query<{ versao: string }>(`
        SELECT CONCAT_WS(':',
            (SELECT COUNT(*) || '.' || COALESCE(MAX(id), 0) FROM emprestimos),
            (SELECT COUNT(*) || '.' || COALESCE(MAX(id), 0) || '.' || COUNT(devolvido_em)
                    || '.' || COALESCE(EXTRACT(EPOCH FROM MAX(devolvido_em))::text, '')
             FROM emprestimo_notebooks),
            (SELECT COUNT(*) || '.' || COALESCE(MAX(id), 0) || '.' || COUNT(devolvido_em)
                    || '.' || COALESCE(EXTRACT(EPOCH FROM MAX(devolvido_em))::text, '')
             FROM emprestimo_celulares)
        ) AS versao
    `);
    return rows[0].versao;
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

/**
 * Registra a devolução. Sem `equipamentos`, devolve tudo o que ainda está
 * com o professor; com a lista de ids, devolve só esses (devolução parcial),
 * e o empréstimo continua em andamento enquanto sobrar algum item.
 * Como o empréstimo só tem itens na tabela do seu tipo, filtrar as duas
 * tabelas pelos mesmos ids é seguro.
 */
export async function devolverEmprestimo(id: number, equipamentos?: number[]): Promise<ResultadoDevolucao> {
    const { rows } = await db.query<{ existe: boolean; devolvidos: number }>(
        `
        WITH n AS (
            UPDATE emprestimo_notebooks SET devolvido_em = NOW()
            WHERE emprestimo_id = $1 AND devolvido_em IS NULL
              AND ($2::int[] IS NULL OR notebook_id = ANY($2::int[]))
            RETURNING 1
        ), c AS (
            UPDATE emprestimo_celulares SET devolvido_em = NOW()
            WHERE emprestimo_id = $1 AND devolvido_em IS NULL
              AND ($2::int[] IS NULL OR celular_id = ANY($2::int[]))
            RETURNING 1
        )
        SELECT
            EXISTS (SELECT 1 FROM emprestimos WHERE id = $1) AS existe,
            ((SELECT COUNT(*) FROM n) + (SELECT COUNT(*) FROM c))::int AS devolvidos
        `,
        [id, equipamentos ?? null]
    );

    const { existe, devolvidos } = rows[0];
    if (!existe) return "nao-encontrado";
    return devolvidos > 0 ? "ok" : "ja-devolvido";
}

export type ResultadoTroca =
    | "ok"
    /** Algum item que sairia não está (mais) com o professor neste empréstimo. */
    | "item-indisponivel"
    /** Algum equipamento novo está num estado que bloqueia empréstimo. */
    | "bloqueado"
    /** Algum equipamento novo já está com o professor neste empréstimo. */
    | "ja-com-professor";

/** Um par da troca: o equipamento que volta e o que vai no lugar dele. */
export type ParTroca = { sai: number; entra: number };

/**
 * Troca um ou mais equipamentos de um empréstimo em andamento, numa única
 * instrução (atômica, tudo ou nada): cada item que sai fica devolvido agora
 * e o novo entra como item do mesmo empréstimo, com no_lugar_de_item
 * apontando para a linha que substituiu.
 *
 * O novo pode ser um equipamento que já foi deste empréstimo e voltou
 * (ex.: devolvido para carregar); só não pode estar com o professor agora.
 *
 * Os itens que saem são travados (FOR UPDATE) antes de tudo: se algum já
 * tiver sido devolvido ou trocado, inclusive por outra pessoa ao mesmo
 * tempo, nada é gravado. Se algum novo já estiver emprestado em outro
 * empréstimo, o índice único parcial recusa com 23505 e nada é gravado.
 * O `tipo` vem do cliente, mas não dá para abusar: se não for o tipo do
 * empréstimo, nenhum item é encontrado e nada acontece.
 *
 * Espera `pares` sem equipamentos repetidos (validado na rota).
 */
export async function trocarEquipamentos(dados: {
    emprestimoId: number;
    tipo: TipoEquipamento;
    pares: ParTroca[];
}): Promise<ResultadoTroca> {
    const { equipamentos, tabela, coluna } = TABELAS[dados.tipo];
    const saem = dados.pares.map((par) => par.sai);
    const entram = dados.pares.map((par) => par.entra);

    const { rows } = await db.query<{ trocados: number; bloqueado: boolean; ja_com_professor: boolean }>(
        `
        WITH pares AS (
            SELECT * FROM UNNEST($2::int[], $3::int[]) AS p(sai, entra)
        ), situacao AS (
            SELECT
                EXISTS (
                    SELECT 1 FROM ${equipamentos} e
                    JOIN estados_equipamento s ON s.id = e.estado_id
                    WHERE e.id = ANY($3::int[]) AND s.bloqueia_emprestimo
                ) AS bloqueado,
                EXISTS (
                    SELECT 1 FROM ${tabela}
                    WHERE emprestimo_id = $1 AND ${coluna} = ANY($3::int[])
                      AND devolvido_em IS NULL
                ) AS ja_com_professor
        ), alvo AS (
            SELECT id, ${coluna} AS equipamento FROM ${tabela}
            WHERE emprestimo_id = $1 AND ${coluna} = ANY($2::int[]) AND devolvido_em IS NULL
            FOR UPDATE
        ), pode AS (
            SELECT (SELECT COUNT(*) FROM alvo) = CARDINALITY($2::int[])
                   AND NOT s.bloqueado AND NOT s.ja_com_professor AS sim
            FROM situacao s
        ), saiu AS (
            UPDATE ${tabela} t SET devolvido_em = NOW()
            FROM alvo, pode
            WHERE t.id = alvo.id AND pode.sim
            RETURNING t.id, alvo.equipamento
        ), entrou AS (
            INSERT INTO ${tabela} (emprestimo_id, ${coluna}, no_lugar_de_item)
            SELECT $1, p.entra, saiu.id
            FROM saiu JOIN pares p ON p.sai = saiu.equipamento
            RETURNING 1
        )
        SELECT (SELECT COUNT(*) FROM entrou)::int AS trocados, s.bloqueado, s.ja_com_professor
        FROM situacao s
        `,
        [dados.emprestimoId, saem, entram]
    );

    const { trocados, bloqueado, ja_com_professor } = rows[0];
    if (trocados === dados.pares.length) return "ok";
    if (bloqueado) return "bloqueado";
    if (ja_com_professor) return "ja-com-professor";
    return "item-indisponivel";
}

export type ResultadoAdicao =
    | "ok"
    | "nao-encontrado"
    /** Tudo já foi devolvido: não dá para adicionar num empréstimo encerrado. */
    | "encerrado"
    /** Algum equipamento escolhido está num estado que bloqueia empréstimo. */
    | "bloqueado";

/**
 * Adiciona equipamentos a um empréstimo em andamento (com algum item ainda
 * com o professor), numa única instrução (atômica, tudo ou nada). Cada um
 * entra como nova linha com adicionado_em = agora.
 *
 * Se algum já estiver emprestado, o índice único parcial recusa com 23505 e
 * nada é gravado. O `tipo` vem do cliente, mas precisa ser o do empréstimo.
 */
export async function adicionarEquipamentos(dados: {
    emprestimoId: number;
    tipo: TipoEquipamento;
    equipamentos: number[];
}): Promise<ResultadoAdicao> {
    const { equipamentos, tabela, coluna } = TABELAS[dados.tipo];

    const { rows } = await db.query<{ existe: boolean; ativo: boolean; bloqueado: boolean; adicionados: number }>(
        `
        WITH alvo AS (
            SELECT e.id FROM emprestimos e
            WHERE e.id = $1 AND e.tipo_emprestimo = $2
              AND EXISTS (
                  SELECT 1 FROM ${tabela}
                  WHERE emprestimo_id = e.id AND devolvido_em IS NULL
              )
        ), bloqueado AS (
            SELECT EXISTS (
                SELECT 1 FROM ${equipamentos} eq
                JOIN estados_equipamento s ON s.id = eq.estado_id
                WHERE eq.id = ANY($3::int[]) AND s.bloqueia_emprestimo
            ) AS sim
        ), entrou AS (
            INSERT INTO ${tabela} (emprestimo_id, ${coluna}, adicionado_em)
            SELECT alvo.id, item, NOW()
            FROM alvo, UNNEST($3::int[]) AS item
            WHERE NOT (SELECT sim FROM bloqueado)
            RETURNING 1
        )
        SELECT
            EXISTS (SELECT 1 FROM emprestimos WHERE id = $1) AS existe,
            EXISTS (SELECT 1 FROM alvo) AS ativo,
            (SELECT sim FROM bloqueado) AS bloqueado,
            (SELECT COUNT(*) FROM entrou)::int AS adicionados
        `,
        [dados.emprestimoId, dados.tipo, dados.equipamentos]
    );

    const { existe, ativo, bloqueado, adicionados } = rows[0];
    if (adicionados === dados.equipamentos.length) return "ok";
    if (!existe) return "nao-encontrado";
    if (!ativo) return "encerrado";
    if (bloqueado) return "bloqueado";
    return "encerrado";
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
