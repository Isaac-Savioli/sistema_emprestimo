"use client";

import { useEffect, useRef } from "react";

/**
 * Uma única dica (tooltip) para a tela inteira: qualquer elemento com
 * data-dica ganha a mesma caixa escura, no hover e no foco do teclado.
 * data-dica-valor (opcional) aparece em destaque, em cima do texto.
 * Some ao rolar a página e com Esc.
 */
export default function Dica() {
    const caixa = useRef<HTMLDivElement>(null);
    const valor = useRef<HTMLSpanElement>(null);
    const texto = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const elemento = caixa.current!;
        // Alvo da dica visível: passar o mouse pelos filhos dele não reposiciona nada
        // (cada reposicionamento mede o layout da página).
        let atual: HTMLElement | null = null;

        function esconder() {
            if (!atual) return;
            atual = null;
            elemento.classList.remove("an-dica-visivel");
        }

        function mostrar(alvo: HTMLElement) {
            if (alvo === atual) return;
            atual = alvo;
            valor.current!.textContent = alvo.dataset.dicaValor ?? "";
            valor.current!.hidden = !alvo.dataset.dicaValor;
            texto.current!.textContent = alvo.dataset.dica ?? "";
            // Camada superior do navegador: fica por cima de um popup aberto. Reabrir
            // a coloca acima de qualquer coisa que tenha entrado nessa camada depois.
            if (elemento.matches(":popover-open")) elemento.hidePopover();
            elemento.showPopover();
            elemento.classList.add("an-dica-visivel");

            const r = alvo.getBoundingClientRect();
            const largura = elemento.offsetWidth;
            const altura = elemento.offsetHeight;
            const esquerda = Math.max(8, Math.min(innerWidth - largura - 8, r.left + r.width / 2 - largura / 2));
            const acima = r.top - altura - 8;
            elemento.style.left = `${esquerda}px`;
            elemento.style.top = `${acima < 8 ? r.bottom + 8 : acima}px`;
        }

        function aoApontar(evento: Event) {
            const alvo = (evento.target as Element | null)?.closest<HTMLElement>("[data-dica]");
            if (alvo) mostrar(alvo);
            else esconder();
        }

        function aoTeclar(evento: KeyboardEvent) {
            if (evento.key === "Escape") esconder();
        }

        document.addEventListener("pointerover", aoApontar);
        document.addEventListener("focusin", aoApontar);
        document.addEventListener("scroll", esconder, true);
        document.addEventListener("keydown", aoTeclar);
        return () => {
            document.removeEventListener("pointerover", aoApontar);
            document.removeEventListener("focusin", aoApontar);
            document.removeEventListener("scroll", esconder, true);
            document.removeEventListener("keydown", aoTeclar);
        };
    }, []);

    return (
        <div ref={caixa} className="an-dica" role="tooltip" aria-hidden="true" popover="manual">
            <span ref={valor} className="an-dica-valor" />
            <span ref={texto} />
        </div>
    );
}
