import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { excluirEmprestimo, paraId } from "@/lib/emprestimos";

type Params = {
    params: Promise<{ id: string }>;
};

function erro(mensagem: string, status: number) {
    return NextResponse.json({ erro: mensagem }, { status });
}

/** Compara em tempo constante para não vazar a senha por medição de tempo. */
function senhaCorreta(senha: string) {
    const esperada = process.env.SENHA_DE_EXCLUSAO;
    if (!esperada) return false;

    const hash = (texto: string) => createHash("sha256").update(texto).digest();
    return timingSafeEqual(hash(senha), hash(esperada));
}

export async function DELETE(request: Request, { params }: Params) {
    const id = paraId((await params).id);
    if (!id) return erro("ID do empréstimo inválido.", 400);

    let senha: unknown;
    try {
        ({ senha } = await request.json());
    } catch {
        return erro("Senha não informada.", 401);
    }

    if (typeof senha !== "string" || !senha) {
        return erro("Senha não informada.", 401);
    }
    if (!senhaCorreta(senha)) {
        return erro("Senha incorreta.", 401);
    }

    try {
        const excluido = await excluirEmprestimo(id);
        if (!excluido) return erro("Empréstimo não encontrado.", 404);

        return NextResponse.json({
            sucesso: true,
            mensagem: "Empréstimo excluído com sucesso.",
        });
    } catch (error) {
        console.error("ERRO AO EXCLUIR EMPRÉSTIMO:", error);
        return erro("Não foi possível excluir o empréstimo.", 500);
    }
}
