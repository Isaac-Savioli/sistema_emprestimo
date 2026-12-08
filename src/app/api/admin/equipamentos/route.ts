import { NextResponse } from "next/server";
import { erro, exigirAdminApi, lerJson } from "@/lib/api";
import { criarEquipamento, normalizarNumero, tipoValido } from "@/lib/admin";
import { codigoErroBanco, idValido } from "@/lib/emprestimos";
import { NOMES_TIPO } from "@/lib/tipos";

export async function POST(request: Request) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    const corpo = await lerJson(request);
    if (!corpo) return erro("Dados inválidos.", 400);

    const { tipo, estado_id } = corpo;
    const numero = normalizarNumero(corpo.numero);

    if (!tipoValido(tipo)) return erro("Escolha notebook ou celular.", 400);
    if (!numero) {
        return erro("O número aceita até 10 caracteres: letras sem acento, números e hífen.", 400);
    }
    if (estado_id !== null && !idValido(estado_id)) return erro("Estado inválido.", 400);

    const nome = NOMES_TIPO[tipo].singular;
    try {
        const id = await criarEquipamento(tipo, numero, estado_id);
        return NextResponse.json({ sucesso: true, id, numero }, { status: 201 });
    } catch (error) {
        const codigo = codigoErroBanco(error);
        if (codigo === "23505") return erro(`Já existe ${nome.toLowerCase()} com o número ${numero}.`, 409);
        if (codigo === "23503") return erro("Esse estado não existe mais. Atualize a página.", 400);

        console.error("ERRO AO CADASTRAR EQUIPAMENTO:", error);
        return erro("Não foi possível cadastrar o equipamento.", 500);
    }
}
