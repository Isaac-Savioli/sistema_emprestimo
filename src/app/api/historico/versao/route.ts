import { NextResponse } from "next/server";
import { exigirAdminApi } from "@/lib/api";
import { versaoHistorico } from "@/lib/emprestimos";

/**
 * Versão atual do histórico (texto que muda a cada alteração). A página do
 * histórico consulta isto de tempos em tempos para saber se precisa buscar
 * a lista de novo, sem baixar o histórico inteiro toda vez.
 */
export async function GET(request: Request) {
    const { resposta } = await exigirAdminApi(request);
    if (resposta) return resposta;

    try {
        return NextResponse.json(
            { versao: await versaoHistorico() },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        console.error("ERRO AO BUSCAR VERSÃO DO HISTÓRICO:", error);
        return NextResponse.json({ erro: "Não foi possível verificar o histórico." }, { status: 500 });
    }
}
