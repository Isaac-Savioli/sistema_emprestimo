import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { db } from "@/lib/db";
import { exigirAdminApi } from "@/lib/api";
import { formatarData, formatarDataHora, hojeISO } from "@/lib/formatar";

type Linha = {
    emprestimo_id: number;
    professor: string;
    data_emprestimo: string;
    tipo: "notebook" | "celular";
    equipamento: string;
    devolvido_em: Date | null;
};

export async function GET(request: Request) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    try {
        const { rows } = await db.query<Linha>(`
            WITH itens AS (
                SELECT en.emprestimo_id, n.id AS equipamento_id, n.numero,
                       'notebook' AS tipo, en.devolvido_em
                FROM emprestimo_notebooks en
                JOIN notebooks n ON n.id = en.notebook_id
                UNION ALL
                SELECT ec.emprestimo_id, c.id, c.numero,
                       'celular', ec.devolvido_em
                FROM emprestimo_celulares ec
                JOIN celulares c ON c.id = ec.celular_id
            )
            SELECT
                e.id AS emprestimo_id,
                e.professor,
                e.data_emprestimo::text AS data_emprestimo,
                i.tipo,
                i.numero AS equipamento,
                i.devolvido_em::timestamptz AS devolvido_em
            FROM emprestimos e
            JOIN itens i ON i.emprestimo_id = e.id
            ORDER BY e.id DESC, i.equipamento_id
        `);

        const dados = rows.map((item) => ({
            "ID Empréstimo": item.emprestimo_id,
            "Professor": item.professor,
            "Data do empréstimo": formatarData(item.data_emprestimo),
            "Tipo": item.tipo === "notebook" ? "Notebook" : "Celular",
            "Equipamento": item.equipamento,
            "Status": item.devolvido_em ? "Devolvido" : "Em andamento",
            // Antes saía no horário UTC do servidor (3h adiantado); agora sai em Brasília.
            "Data da devolução": item.devolvido_em ? formatarDataHora(item.devolvido_em) : "",
        }));

        const planilha = XLSX.utils.json_to_sheet(dados);
        planilha["!cols"] = [
            { wch: 15 },
            { wch: 25 },
            { wch: 20 },
            { wch: 12 },
            { wch: 14 },
            { wch: 15 },
            { wch: 20 },
        ];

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
