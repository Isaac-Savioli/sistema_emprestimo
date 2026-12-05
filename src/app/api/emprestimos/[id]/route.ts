import { NextResponse } from "next/server";
import { buscarEmprestimo, devolverEmprestimo, paraId } from "@/lib/emprestimos";

type Params = {
    params: Promise<{ id: string }>;
};

function erro(mensagem: string, status: number) {
    return NextResponse.json({ erro: mensagem }, { status });
}

export async function GET(_request: Request, { params }: Params) {
    const id = paraId((await params).id);
    if (!id) return erro("Empréstimo não encontrado.", 404);

    try {
        const emprestimo = await buscarEmprestimo(id);
        return emprestimo
            ? NextResponse.json(emprestimo)
            : erro("Empréstimo não encontrado.", 404);
    } catch (error) {
        console.error("ERRO AO BUSCAR EMPRÉSTIMO:", error);
        return erro("Não foi possível buscar o empréstimo.", 500);
    }
}

export async function PATCH(_request: Request, { params }: Params) {
    const id = paraId((await params).id);
    if (!id) return erro("Este empréstimo não existe.", 404);

    try {
        const resultado = await devolverEmprestimo(id);

        if (resultado === "nao-encontrado") {
            return erro("Este empréstimo não existe.", 404);
        }
        if (resultado === "ja-devolvido") {
            return erro("Este empréstimo já foi devolvido.", 409);
        }

        return NextResponse.json({
            sucesso: true,
            mensagem: "Empréstimo devolvido com sucesso.",
        });
    } catch (error) {
        console.error("ERRO AO DEVOLVER EMPRÉSTIMO:", error);
        return erro("Não foi possível registrar a devolução.", 500);
    }
}
