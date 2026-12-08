import { NextResponse } from "next/server";
import { erro, lerJson, origemValida } from "@/lib/api";
import {
    codigoErroBanco,
    EquipamentoBloqueadoError,
    idValido,
    registrarEmprestimo,
} from "@/lib/emprestimos";
import { hojeISO } from "@/lib/formatar";
import type { TipoEquipamento } from "@/lib/tipos";

const NOME_VALIDO = /^[\p{L}\s.'-]{3,80}$/u;
const DATA_VALIDA = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-02-31" passa na regex mas não existe; aqui é recusada. */
function dataExiste(data: string) {
    const convertida = new Date(`${data}T00:00:00Z`);
    return !Number.isNaN(convertida.getTime()) && convertida.toISOString().startsWith(data);
}

export async function POST(request: Request) {
    if (!origemValida(request)) return erro("Requisição não permitida.", 403);

    const body = await lerJson(request);
    if (!body) return erro("Dados do empréstimo inválidos.", 400);

    const professor = typeof body.professor === "string"
        ? body.professor.trim().replace(/\s+/g, " ")
        : "";
    const data = typeof body.data === "string" ? body.data : "";
    const tipo = body.tipo as TipoEquipamento;
    const equipamentos = tipo === "notebook" ? body.notebooks : body.celulares;

    if (!NOME_VALIDO.test(professor)) {
        return erro("Informe um nome de professor válido.", 400);
    }
    if (!DATA_VALIDA.test(data) || !dataExiste(data)) {
        return erro("Informe uma data válida.", 400);
    }
    if (data < hojeISO()) {
        return erro("A data não pode ser anterior a hoje.", 400);
    }
    if (tipo !== "notebook" && tipo !== "celular") {
        return erro("Tipo de empréstimo inválido.", 400);
    }
    if (
        !Array.isArray(equipamentos) ||
        equipamentos.length === 0 ||
        equipamentos.length > 100 ||
        !equipamentos.every(idValido)
    ) {
        return erro(`Selecione pelo menos um ${tipo}.`, 400);
    }

    try {
        const emprestimoId = await registrarEmprestimo({
            professor,
            data,
            tipo,
            equipamentos: [...new Set(equipamentos as number[])],
        });

        return NextResponse.json({ sucesso: true, emprestimoId }, { status: 201 });
    } catch (error) {
        // Estado que bloqueia (ex.: manutenção) definido pelo admin.
        if (error instanceof EquipamentoBloqueadoError) {
            return erro(
                "Um dos equipamentos escolhidos não pode ser emprestado agora (ex.: em manutenção). A lista foi atualizada, escolha novamente.",
                409
            );
        }

        const codigo = codigoErroBanco(error);

        // Índice único parcial: outra pessoa emprestou o mesmo item segundos antes.
        if (codigo === "23505") {
            return erro(
                `Um dos ${tipo === "notebook" ? "notebooks" : "celulares"} escolhidos acabou de ser emprestado. A lista foi atualizada, escolha novamente.`,
                409
            );
        }
        // Chave estrangeira: id de equipamento que não existe.
        if (codigo === "23503") {
            return erro("Equipamento inválido. Atualize a página e tente de novo.", 400);
        }

        console.error("ERRO AO REGISTRAR EMPRÉSTIMO:", error);
        return erro("Não foi possível registrar o empréstimo.", 500);
    }
}
