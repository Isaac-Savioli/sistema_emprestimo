import { NextResponse } from "next/server";
import { exigirAdminApi } from "@/lib/api";
import { listarHistorico } from "@/lib/emprestimos";

export async function GET(request: Request) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    try {
        return NextResponse.json(await listarHistorico());
    } catch (error) {
        console.error("ERRO AO BUSCAR HISTÓRICO DE EMPRÉSTIMOS:", error);
        return NextResponse.json(
            { erro: "Não foi possível buscar o histórico de empréstimos." },
            { status: 500 }
        );
    }
}
