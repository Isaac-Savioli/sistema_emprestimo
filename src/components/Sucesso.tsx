import type { ReactNode } from "react";

type SucessoProps = {
    titulo: string;
    children?: ReactNode;
};

/** Popup de confirmação exibido por ~1,5s antes de voltar ao início. */
export default function Sucesso({ titulo, children }: SucessoProps) {
    return (
        <div className="sobreposicao sobreposicao-sucesso">
            <div className="popup-sucesso" role="status" aria-live="polite">
                <div className="popup-sucesso-icone" aria-hidden="true">
                    ✓
                </div>
                <h2>{titulo}</h2>
                {children}
                <p>Redirecionando para a página inicial.</p>
            </div>
        </div>
    );
}
