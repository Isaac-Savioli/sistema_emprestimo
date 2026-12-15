import "server-only";

import { db } from "@/lib/db";
import { hojeISO } from "@/lib/formatar";
import {
    calcularAnalytics,
    calcularPaginaEquipamentos,
    type Analytics,
    type ChavePeriodo,
    type PaginaEquipamentos,
    type EquipamentoBruto,
    type ItemBruto,
    type Tipo,
} from "@/lib/analytics-calculo";

// Dados da tela de analytics. Duas consultas em paralelo (itens e equipamentos)
// e o resto é calculado aqui no servidor, para os quatro períodos de uma vez:
// trocar de período na tela não volta ao banco.
//
// Lê todos os itens já emprestados. No volume de uma escola (alguns milhares
// por ano) isso é leve; se um dia passar de dezenas de milhares, o caminho é
// agregar por dia no SQL antes de trazer.

/** Todos os itens já emprestados e todos os equipamentos, prontos para os cálculos. */
async function carregarBrutos(): Promise<{ itens: ItemBruto[]; equipamentos: EquipamentoBruto[] }> {
    const [itens, equipamentos] = await Promise.all([
        db.query<{
            emprestimo_id: number;
            professor: string;
            data: string;
            tipo: Tipo;
            equipamento_id: number;
            /** "AAAA-MM-DD HH:MM" no horário de Brasília. */
            devolvido_local: string | null;
        }>(`
            SELECT e.id AS emprestimo_id, e.professor, e.data_emprestimo::text AS data,
                   i.tipo, i.equipamento_id,
                   -- A coluna é "timestamp" sem fuso; ::timestamptz garante o instante correto.
                   -- A conversão para Brasília é feita aqui: no banco é bem mais barata
                   -- que formatar cada data no JavaScript.
                   to_char(i.devolvido_em::timestamptz AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') AS devolvido_local
            FROM (
                SELECT emprestimo_id, 'notebook' AS tipo, notebook_id AS equipamento_id, devolvido_em
                FROM emprestimo_notebooks
                UNION ALL
                SELECT emprestimo_id, 'celular', celular_id, devolvido_em
                FROM emprestimo_celulares
            ) i
            JOIN emprestimos e ON e.id = i.emprestimo_id
        `),
        db.query<EquipamentoBruto>(`
            SELECT 'notebook' AS tipo, n.id, n.numero, s.nome AS estado, s.cor,
                   COALESCE(s.bloqueia_emprestimo, FALSE) AS bloqueia
            FROM notebooks n
            LEFT JOIN estados_equipamento s ON s.id = n.estado_id
            UNION ALL
            SELECT 'celular', c.id, c.numero, s.nome, s.cor, COALESCE(s.bloqueia_emprestimo, FALSE)
            FROM celulares c
            LEFT JOIN estados_equipamento s ON s.id = c.estado_id
        `),
    ]);

    const brutos: ItemBruto[] = itens.rows.map((linha) => {
        const devolvido = linha.devolvido_local;
        return {
            emprestimoId: linha.emprestimo_id,
            professor: linha.professor,
            data: linha.data,
            tipo: linha.tipo,
            equipamentoId: linha.equipamento_id,
            devolvidoData: devolvido ? devolvido.slice(0, 10) : null,
            devolvidoHora: devolvido ? Number(devolvido.slice(11, 13)) : null,
            devolvidoHorario: devolvido ? devolvido.slice(11, 16) : null,
        };
    });

    return { itens: brutos, equipamentos: equipamentos.rows };
}

export async function carregarAnalytics(): Promise<Analytics> {
    const { itens, equipamentos } = await carregarBrutos();
    return calcularAnalytics(itens, equipamentos, hojeISO());
}

export async function carregarPaginaEquipamentos(chave: ChavePeriodo): Promise<PaginaEquipamentos> {
    const { itens, equipamentos } = await carregarBrutos();
    return calcularPaginaEquipamentos(itens, equipamentos, hojeISO(), chave);
}
