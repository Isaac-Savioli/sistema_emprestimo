import { Check } from "lucide-react";
import type { ReactNode } from "react";

type SucessoProps = {
    titulo: string;
    children?: ReactNode;
};

/** Tela de confirmação exibida por ~1,5s antes de voltar ao início. */
export default function Sucesso({ titulo, children }: SucessoProps) {
    return (
        <div className="sobreposicao">
            <div className="modal modal-sucesso" role="status" aria-live="polite">
                <span className="sucesso-icone" aria-hidden="true">
                    <Check size={28} strokeWidth={3} />
                </span>
                <h2>{titulo}</h2>
                {children}
                <p className="texto-suave">Voltando para o início…</p>
            </div>
        </div>
    );
}
