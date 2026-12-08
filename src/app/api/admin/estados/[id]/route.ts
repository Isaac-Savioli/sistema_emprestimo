import { NextResponse } from "next/server";
import { erro, exigirAdminApi, lerJson } from "@/lib/api";
import { atualizarEstado, excluirEstado, validarEstado } from "@/lib/admin";
import { codigoErroBanco, paraId } from "@/lib/emprestimos";

type Params = {
    params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, { params }: Params) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    const id = paraId((await params).id);
    if (!id) return erro("Estado não encontrado.", 404);

    const corpo = await lerJson(request);
    if (!corpo) return erro("Dados inválidos.", 400);

    const dados = validarEstado(corpo);
    if (typeof dados === "string") return erro(dados, 400);

    try {
        const atualizado = await atualizarEstado(id, dados);
        return atualizado
            ? NextResponse.json({ sucesso: true })
            : erro("Estado não encontrado.", 404);
    } catch (error) {
        if (codigoErroBanco(error) === "23505") {
            return erro(`Já existe um estado chamado "${dados.nome}".`, 409);
        }
        console.error("ERRO AO ATUALIZAR ESTADO:", error);
        return erro("Não foi possível salvar o estado.", 500);
    }
}

export async function DELETE(request: Request, { params }: Params) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    const id = paraId((await params).id);
    if (!id) return erro("Estado não encontrado.", 404);

    try {
        const excluido = await excluirEstado(id);
        return excluido
            ? NextResponse.json({ sucesso: true })
            : erro("Estado não encontrado.", 404);
    } catch (error) {
        console.error("ERRO AO EXCLUIR ESTADO:", error);
        return erro("Não foi possível excluir o estado.", 500);
    }
}
