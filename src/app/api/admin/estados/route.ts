import { NextResponse } from "next/server";
import { erro, exigirAdminApi, lerJson } from "@/lib/api";
import { criarEstado, validarEstado } from "@/lib/admin";
import { codigoErroBanco } from "@/lib/emprestimos";

export async function POST(request: Request) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    const corpo = await lerJson(request);
    if (!corpo) return erro("Dados inválidos.", 400);

    const dados = validarEstado(corpo);
    if (typeof dados === "string") return erro(dados, 400);

    try {
        const id = await criarEstado(dados);
        return NextResponse.json({ sucesso: true, id }, { status: 201 });
    } catch (error) {
        if (codigoErroBanco(error) === "23505") {
            return erro(`Já existe um estado chamado "${dados.nome}".`, 409);
        }
        console.error("ERRO AO CRIAR ESTADO:", error);
        return erro("Não foi possível criar o estado.", 500);
    }
}
