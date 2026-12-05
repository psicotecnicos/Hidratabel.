// Carregar estatísticas na página inicial
document.addEventListener('DOMContentLoaded', async function() {
    await carregarEstatisticas();
});

// Carregar estatísticas do Supabase
async function carregarEstatisticas() {
    const totalPostos = document.getElementById('total-postos');
    const totalBairros = document.getElementById('total-bairros');
    
    if (!totalPostos && !totalBairros) return;

    try {
        const postosAprovados = await buscarPostosAprovados();
        const total = postosAprovados.length;
        const bairrosUnicos = new Set(
            postosAprovados
                .map(p => (p.bairro || '').trim().toLowerCase())
                .filter(Boolean)
        ).size;

        if (totalPostos) {
            animarNumero(totalPostos, total);
        }
        if (totalBairros) {
            animarNumero(totalBairros, bairrosUnicos);
        }
    } catch (erro) {
        console.error('Erro ao carregar estatísticas:', erro);
        if (totalPostos) totalPostos.textContent = '0';
        if (totalBairros) totalBairros.textContent = '0';
    }
}

// Animar número com requestAnimationFrame
function animarNumero(elemento, valorFinal) {
    if (!elemento) return;

    if (elemento._animFrame) {
        cancelAnimationFrame(elemento._animFrame);
        elemento._animFrame = null;
    }

    if (!valorFinal || valorFinal <= 0) {
        elemento.textContent = '0';
        return;
    }

    const duracao = 450;
    const inicio = performance.now();

    function passo(agora) {
        const progresso = Math.min((agora - inicio) / duracao, 1);
        elemento.textContent = Math.round(progresso * valorFinal);
        if (progresso < 1) {
            elemento._animFrame = requestAnimationFrame(passo);
        } else {
            elemento._animFrame = null;
        }
    }

    elemento._animFrame = requestAnimationFrame(passo);
}
