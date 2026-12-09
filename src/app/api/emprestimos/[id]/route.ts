import { NextResponse } from "next/server";
import { erro, lerJson, origemValida } from "@/lib/api";
import { buscarEmprestimo, devolverEmprestimo, idValido, paraId } from "@/lib/emprestimos";
import { obterAdmin } from "@/lib/sessao";

type Params = {
    params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: Params) {
    const id = paraId((await params).id);
    if (!id) return erro("Empréstimo não encontrado.", 404);

    try {
        const emprestimo = await buscarEmprestimo(id);
        // Empréstimos já devolvidos fazem parte do histórico, que é só para admins.
        // Sem isso, trocar o número na URL listaria todo o histórico da escola.
        if (!emprestimo || (emprestimo.devolvido && !(await obterAdmin()))) {
            return erro("Empréstimo não encontrado.", 404);
        }
        return NextResponse.json(emprestimo);
    } catch (error) {
        console.error("ERRO AO BUSCAR EMPRÉSTIMO:", error);
        return erro("Não foi possível buscar o empréstimo.", 500);
    }
}

export async function PATCH(request: Request, { params }: Params) {
    if (!origemValida(request)) return erro("Requisição não permitida.", 403);

    const id = paraId((await params).id);
    if (!id) return erro("Este empréstimo não existe.", 404);

    // Sem corpo: devolve tudo. Com { equipamentos: [ids] }: só esses (devolução parcial).
    const body = await lerJson(request);
    let equipamentos: number[] | undefined;
    if (body && body.equipamentos !== undefined) {
        const lista = body.equipamentos;
        if (!Array.isArray(lista) || lista.length === 0 || lista.length > 100 || !lista.every(idValido)) {
            return erro("Selecione pelo menos um equipamento para devolver.", 400);
        }
        equipamentos = [...new Set(lista as number[])];
    }

    try {
        const resultado = await devolverEmprestimo(id, equipamentos);

        if (resultado === "nao-encontrado") {
            return erro("Este empréstimo não existe.", 404);
        }
        if (resultado === "ja-devolvido") {
            return erro(
                equipamentos
                    ? "Os equipamentos escolhidos já foram devolvidos. A lista foi atualizada."
                    : "Este empréstimo já foi devolvido.",
                409
            );
        }

        return NextResponse.json({
            sucesso: true,
            mensagem: "Devolução registrada com sucesso.",
        });
    } catch (error) {
        console.error("ERRO AO DEVOLVER EMPRÉSTIMO:", error);
        return erro("Não foi possível registrar a devolução.", 500);
    }
}
