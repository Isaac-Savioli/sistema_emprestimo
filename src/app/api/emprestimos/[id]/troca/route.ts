import { NextResponse } from "next/server";
import { erro, lerJson, origemValida } from "@/lib/api";
import {
    codigoErroBanco,
    idValido,
    paraId,
    trocarEquipamentos,
    type ParTroca,
} from "@/lib/emprestimos";
import { NOMES_TIPO, type TipoEquipamento } from "@/lib/tipos";

type Params = {
    params: Promise<{ id: string }>;
};

/** Limite de pares numa troca (só para não aceitar listas absurdas). */
const MAXIMO_PARES = 100;

/**
 * Troca equipamentos de um empréstimo em andamento:
 * { tipo, trocas: [{ sai, entra }, ...] }. Ou todas entram, ou nenhuma.
 */
export async function POST(request: Request, { params }: Params) {
    if (!origemValida(request)) return erro("Requisição não permitida.", 403);

    const emprestimoId = paraId((await params).id);
    if (!emprestimoId) return erro("Este empréstimo não existe.", 404);

    const body = await lerJson(request);
    if (!body) return erro("Dados da troca inválidos.", 400);

    const tipo = body.tipo as TipoEquipamento;
    const trocas: unknown = body.trocas;

    if (tipo !== "notebook" && tipo !== "celular") {
        return erro("Tipo de equipamento inválido.", 400);
    }
    if (!Array.isArray(trocas) || trocas.length === 0) {
        return erro("Escolha pelo menos um equipamento para trocar.", 400);
    }
    if (trocas.length > MAXIMO_PARES) {
        return erro("Equipamentos demais numa só troca.", 400);
    }

    const pares: ParTroca[] = [];
    for (const par of trocas) {
        const { sai, entra } = (par ?? {}) as Record<string, unknown>;
        if (!idValido(sai)) return erro("Escolha o equipamento que vai sair.", 400);
        if (!idValido(entra)) return erro("Escolha o equipamento que vai entrar no lugar.", 400);
        pares.push({ sai, entra });
    }

    const saem = new Set(pares.map((par) => par.sai));
    const entram = new Set(pares.map((par) => par.entra));
    if (saem.size !== pares.length || entram.size !== pares.length) {
        return erro("Cada equipamento só pode aparecer uma vez na troca.", 400);
    }
    if (pares.some((par) => entram.has(par.sai))) {
        return erro("Um equipamento não pode ser trocado por ele mesmo.", 400);
    }

    const nomes = NOMES_TIPO[tipo];
    const umOuAlgum = pares.length === 1 ? `O ${nomes.singular.toLowerCase()}` : `Um dos ${nomes.plural.toLowerCase()}`;

    try {
        const resultado = await trocarEquipamentos({ emprestimoId, tipo, pares });

        if (resultado === "bloqueado") {
            return erro(
                `${umOuAlgum} escolhido${pares.length === 1 ? "" : "s"} não pode ser emprestado agora (ex.: em manutenção). Escolha outro.`,
                409
            );
        }
        if (resultado === "ja-com-professor") {
            return erro(`${umOuAlgum} escolhido${pares.length === 1 ? "" : "s"} já está com o professor neste empréstimo.`, 409);
        }
        if (resultado === "item-indisponivel") {
            return erro(
                `${umOuAlgum} que ia${pares.length === 1 ? "" : "m"} voltar não está mais com o professor (já foi devolvido ou trocado). A página foi atualizada.`,
                409
            );
        }

        return NextResponse.json({ sucesso: true, mensagem: "Troca registrada com sucesso." });
    } catch (error) {
        const codigo = codigoErroBanco(error);

        // Índice único parcial: um novo equipamento está emprestado em outro empréstimo.
        if (codigo === "23505") {
            return erro(
                `${umOuAlgum} escolhido${pares.length === 1 ? "" : "s"} acabou de ser emprestado. Escolha outro.`,
                409
            );
        }
        // Chave estrangeira: id de equipamento que não existe.
        if (codigo === "23503") {
            return erro("Equipamento inválido. Atualize a página e tente de novo.", 400);
        }

        console.error("ERRO AO TROCAR EQUIPAMENTOS:", error);
        return erro("Não foi possível registrar a troca.", 500);
    }
}
