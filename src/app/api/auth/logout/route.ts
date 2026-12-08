import { NextResponse } from "next/server";
import { erro, origemValida } from "@/lib/api";
import { encerrarSessao } from "@/lib/sessao";

export async function POST(request: Request) {
    if (!origemValida(request)) return erro("Requisição não permitida.", 403);

    try {
        await encerrarSessao();
        return NextResponse.json({ sucesso: true });
    } catch (error) {
        console.error("ERRO AO SAIR:", error);
        return erro("Não foi possível sair. Tente de novo.", 500);
    }
}
