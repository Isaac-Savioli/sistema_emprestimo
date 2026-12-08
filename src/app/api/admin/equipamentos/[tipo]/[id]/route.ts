import { NextResponse } from "next/server";
import { erro, exigirAdminApi, lerJson } from "@/lib/api";
import { definirEstadoEquipamento, excluirEquipamento, tipoValido } from "@/lib/admin";
import { codigoErroBanco, idValido, paraId } from "@/lib/emprestimos";
import type { TipoEquipamento } from "@/lib/tipos";

type Params = {
    params: Promise<{ tipo: string; id: string }>;
};

async function lerParams(params: Params["params"]) {
    const { tipo, id } = await params;
    return tipoValido(tipo) ? { tipo: tipo as TipoEquipamento, id: paraId(id) } : { tipo: null, id: null };
}

/** Troca o estado do equipamento (estado_id: número ou null para "sem estado"). */
export async function PATCH(request: Request, { params }: Params) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    const { tipo, id } = await lerParams(params);
    if (!tipo || !id) return erro("Equipamento não encontrado.", 404);

    const corpo = await lerJson(request);
    const estadoId = corpo?.estado_id;
    if (estadoId === undefined || (estadoId !== null && !idValido(estadoId))) {
        return erro("Estado inválido.", 400);
    }

    try {
        const atualizado = await definirEstadoEquipamento(tipo, id, estadoId);
        return atualizado
            ? NextResponse.json({ sucesso: true })
            : erro("Equipamento não encontrado.", 404);
    } catch (error) {
        if (codigoErroBanco(error) === "23503") {
            return erro("Esse estado não existe mais. Atualize a página.", 400);
        }
        console.error("ERRO AO ALTERAR ESTADO DO EQUIPAMENTO:", error);
        return erro("Não foi possível alterar o estado.", 500);
    }
}

export async function DELETE(request: Request, { params }: Params) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    const { tipo, id } = await lerParams(params);
    if (!tipo || !id) return erro("Equipamento não encontrado.", 404);

    try {
        const excluido = await excluirEquipamento(tipo, id);
        return excluido
            ? NextResponse.json({ sucesso: true })
            : erro("Equipamento não encontrado.", 404);
    } catch (error) {
        if (codigoErroBanco(error) === "23503") {
            return erro(
                "Este equipamento tem empréstimos no histórico e não pode ser excluído. Para tirá-lo de uso, coloque-o num estado que bloqueia empréstimo.",
                409
            );
        }
        console.error("ERRO AO EXCLUIR EQUIPAMENTO:", error);
        return erro("Não foi possível excluir o equipamento.", 500);
    }
}
