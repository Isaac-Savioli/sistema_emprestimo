import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { db } from "@/lib/db";
import { exigirAdminApi } from "@/lib/api";
import { SQL_ITENS } from "@/lib/emprestimos";
import { hojeISO } from "@/lib/formatar";

/** Uma linha da planilha = um equipamento dentro de um empréstimo. */
type Linha = {
    emprestimo_id: number;
    professor: string;
    data_emprestimo: string;
    tipo: "notebook" | "celular";
    equipamento: string;
    devolvido_em: Date | null;
    /** Quando foi adicionado a um empréstimo já em andamento. */
    adicionado_em: Date | null;
    /** Quando foi com o professor, se não foi no empréstimo original (adição ou troca). */
    entrou_em: Date | null;
    /** Número do equipamento que entrou no lugar deste numa troca. */
    trocado_por: string | null;
    /** Número do equipamento que este substituiu numa troca. */
    no_lugar_de: string | null;
};

// ---------- Datas como datas de verdade no Excel ----------
// Gravadas como número de série do Excel (dias desde 30/12/1899) com formato
// de data, para dar para filtrar e ordenar. O número é calculado a partir do
// horário de Brasília: a conversão própria do SheetJS usaria o fuso do
// servidor (UTC na Vercel), adiantando tudo em 3 horas.

const FORMATO_DATA = "dd/mm/yyyy";
const FORMATO_DATA_HORA = "dd/mm/yyyy hh:mm";
const INICIO_EXCEL = Date.UTC(1899, 11, 30);
const UM_DIA = 24 * 60 * 60 * 1000;

const PARTES_BRASILIA = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

/** Instante -> número de série do Excel com o relógio de Brasília (precisão de minutos). */
function serialDataHora(instante: Date) {
    const p = Object.fromEntries(PARTES_BRASILIA.formatToParts(instante).map(({ type, value }) => [type, Number(value)]));
    return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - INICIO_EXCEL) / UM_DIA;
}

/** "2026-12-09" -> número de série do Excel (sem hora). */
function serialData(data: string) {
    const [ano, mes, dia] = data.slice(0, 10).split("-").map(Number);
    return (Date.UTC(ano, mes - 1, dia) - INICIO_EXCEL) / UM_DIA;
}

// ---------- Conteúdo das colunas ----------

function comoSaiu(item: Linha) {
    if (item.adicionado_em) return "Adicionado";
    if (item.no_lugar_de) return "Troca";
    return "Empréstimo";
}

/**
 * "Devolvido (parcial)": voltou antes do restante do empréstimo (que ainda
 * está em andamento ou foi devolvido depois). Numa devolução completa todos
 * os itens recebem o mesmo horário, então nenhum deles é "parcial".
 */
function situacao(item: Linha, ultimaDevolucao: number | undefined, temPendente: boolean) {
    if (item.trocado_por) return "Trocado";
    if (!item.devolvido_em) return "Em andamento";
    const parcial = temPendente || item.devolvido_em.getTime() < (ultimaDevolucao ?? 0);
    return parcial ? "Devolvido (parcial)" : "Devolvido";
}

/** Só o vínculo das trocas; datas e origem já têm colunas próprias. */
function observacao(item: Linha) {
    const partes: string[] = [];
    if (item.no_lugar_de) partes.push(`No lugar do ${item.no_lugar_de}`);
    if (item.trocado_por) partes.push(`Trocado pelo ${item.trocado_por}`);
    return partes.join(" · ");
}

const COLUNAS = [
    { titulo: "ID Empréstimo", largura: 14 },
    { titulo: "Professor", largura: 25 },
    { titulo: "Data do empréstimo", largura: 18 },
    { titulo: "Tipo", largura: 10 },
    { titulo: "Equipamento", largura: 13 },
    { titulo: "Como saiu", largura: 12 },
    { titulo: "Saída", largura: 17 },
    { titulo: "Status", largura: 19 },
    { titulo: "Devolução", largura: 17 },
    { titulo: "Observação", largura: 32 },
] as const;

type Celula = string | number | { serial: number; formato: string };

export async function GET(request: Request) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    try {
        // Dentro de cada empréstimo, as linhas seguem a ordem dos acontecimentos:
        // primeiro os itens originais (por número), depois adições e trocas
        // pela hora em que cada um foi com o professor.
        const { rows } = await db.query<Linha>(`
            WITH itens AS (${SQL_ITENS})
            SELECT
                e.id AS emprestimo_id,
                e.professor,
                e.data_emprestimo::text AS data_emprestimo,
                i.tipo,
                i.numero AS equipamento,
                i.devolvido_em::timestamptz AS devolvido_em,
                i.adicionado_em::timestamptz AS adicionado_em,
                i.entrou_em::timestamptz AS entrou_em,
                i.trocado_por,
                i.no_lugar_de
            FROM emprestimos e
            JOIN itens i ON i.emprestimo_id = e.id
            ORDER BY e.id DESC, i.entrou_em NULLS FIRST, i.id, i.item_id
        `);

        // Por empréstimo: horário da última devolução (fora trocas) e se ainda há item com o professor.
        const ultimaDevolucao = new Map<number, number>();
        const temPendente = new Set<number>();
        for (const item of rows) {
            if (!item.devolvido_em) temPendente.add(item.emprestimo_id);
            else if (!item.trocado_por) {
                const atual = ultimaDevolucao.get(item.emprestimo_id) ?? 0;
                ultimaDevolucao.set(item.emprestimo_id, Math.max(atual, item.devolvido_em.getTime()));
            }
        }

        const linhas: Celula[][] = rows.map((item) => [
            item.emprestimo_id,
            item.professor,
            { serial: serialData(item.data_emprestimo), formato: FORMATO_DATA },
            item.tipo === "notebook" ? "Notebook" : "Celular",
            item.equipamento,
            comoSaiu(item),
            // Itens do empréstimo original só têm a data (o empréstimo não guarda hora).
            item.entrou_em
                ? { serial: serialDataHora(item.entrou_em), formato: FORMATO_DATA_HORA }
                : { serial: serialData(item.data_emprestimo), formato: FORMATO_DATA },
            situacao(item, ultimaDevolucao.get(item.emprestimo_id), temPendente.has(item.emprestimo_id)),
            // Para itens trocados, é o momento da troca.
            item.devolvido_em ? { serial: serialDataHora(item.devolvido_em), formato: FORMATO_DATA_HORA } : "",
            observacao(item),
        ]);

        const planilha = XLSX.utils.aoa_to_sheet([
            COLUNAS.map((coluna) => coluna.titulo),
            ...linhas.map((linha) => linha.map((celula) => (typeof celula === "object" ? celula.serial : celula))),
        ]);
        // Aplica o formato de data nas células que são datas (a linha 0 é o cabeçalho).
        linhas.forEach((linha, indice) => {
            linha.forEach((celula, coluna) => {
                if (typeof celula !== "object") return;
                const endereco = XLSX.utils.encode_cell({ r: indice + 1, c: coluna });
                planilha[endereco].z = celula.formato;
            });
        });
        planilha["!cols"] = COLUNAS.map((coluna) => ({ wch: coluna.largura }));

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, planilha, "Histórico");

        const arquivo = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

        return new NextResponse(arquivo, {
            headers: {
                "Content-Type":
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "Content-Disposition": `attachment; filename="historico-emprestimos-${hojeISO()}.xlsx"`,
            },
        });
    } catch (error) {
        console.error("ERRO AO EXPORTAR HISTÓRICO:", error);
        return NextResponse.json(
            { erro: "Não foi possível gerar a planilha." },
            { status: 500 }
        );
    }
}
