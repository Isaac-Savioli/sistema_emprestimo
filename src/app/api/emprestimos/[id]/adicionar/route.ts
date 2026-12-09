import { NextResponse } from "next/server";
import { erro, lerJson, origemValida } from "@/lib/api";
import { adicionarEquipamentos, codigoErroBanco, idValido, paraId } from "@/lib/emprestimos";
import { NOMES_TIPO, type TipoEquipamento } from "@/lib/tipos";

type Params = {
    params: Promise<{ id: string }>;
};

/** Adiciona equipamentos a um empréstimo em andamento: { tipo, equipamentos: [ids] }. */
export async function POST(request: Request, { params }: Params) {
    if (!origemValida(request)) return erro("Requisição não permitida.", 403);

    const emprestimoId = paraId((await params).id);
    if (!emprestimoId) return erro("Este empréstimo não existe.", 404);

    const body = await lerJson(request);
    if (!body) return erro("Dados inválidos.", 400);

    const tipo = body.tipo as TipoEquipamento;
    const lista = body.equipamentos;

    if (tipo !== "notebook" && tipo !== "celular") {
        return erro("Tipo de equipamento inválido.", 400);
    }

    const nomes = NOMES_TIPO[tipo];
    if (!Array.isArray(lista) || lista.length === 0 || lista.length > 100 || !lista.every(idValido)) {
        return erro(`Selecione pelo menos um ${nomes.singular.toLowerCase()} para adicionar.`, 400);
    }
    const equipamentos = [...new Set(lista as number[])];
    const umOuAlgum =
        equipamentos.length === 1
            ? `O ${nomes.singular.toLowerCase()} escolhido`
            : `Um dos ${nomes.plural.toLowerCase()} escolhidos`;

    try {
        const resultado = await adicionarEquipamentos({ emprestimoId, tipo, equipamentos });

        if (resultado === "nao-encontrado") {
            return erro("Este empréstimo não existe.", 404);
        }
        if (resultado === "encerrado") {
            return erro("Este empréstimo já foi todo devolvido. Faça um novo empréstimo.", 409);
        }
        if (resultado === "bloqueado") {
            return erro(`${umOuAlgum} não pode ser emprestado agora (ex.: em manutenção). Escolha outro.`, 409);
        }

        return NextResponse.json({ sucesso: true, mensagem: "Equipamentos adicionados com sucesso." });
    } catch (error) {
        const codigo = codigoErroBanco(error);

        // Índice único parcial: algum já está emprestado (neste ou em outro empréstimo).
        if (codigo === "23505") {
            return erro(`${umOuAlgum} acabou de ser emprestado. Escolha outro.`, 409);
        }
        // Chave estrangeira: id de equipamento que não existe.
        if (codigo === "23503") {
            return erro("Equipamento inválido. Atualize a página e tente de novo.", 400);
        }

        console.error("ERRO AO ADICIONAR EQUIPAMENTOS:", error);
        return erro("Não foi possível adicionar os equipamentos.", 500);
    }
}
