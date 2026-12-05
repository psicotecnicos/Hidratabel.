let carregandoAdmin = false;

function renderizarEstadoAdmin(container, mensagem, ehErro = false) {
    if (!container) return;
    if (ehErro) {
        container.innerHTML = `<div class="admin-error-state"><strong>Não foi possível carregar os pontos:</strong><span>${escapeHtml(mensagem)}</span></div>`;
    } else {
        container.innerHTML = `<p class="admin-empty-state">${escapeHtml(mensagem)}</p>`;
    }
}

// Carregar dados do painel administrativo (1 única consulta ao banco)
async function carregarDadosAdmin() {
    if (carregandoAdmin) return;
    carregandoAdmin = true;

    const listaPendentes = document.getElementById('lista-pendentes');
    const listaAprovados = document.getElementById('lista-aprovados');

    if (listaPendentes) {
        listaPendentes.innerHTML = '<p class="admin-empty-state">Carregando...</p>';
    }
    if (listaAprovados) {
        listaAprovados.innerHTML = '<p class="admin-empty-state">Carregando...</p>';
    }

    try {
        let resultado;
        if (typeof buscarTodosPostosDetalhado === 'function') {
            resultado = await buscarTodosPostosDetalhado();
        } else {
            const lista = await buscarTodosPostos();
            resultado = { dados: Array.isArray(lista) ? lista : [], erro: null };
        }

        if (resultado.erro) {
            console.error('Erro ao carregar painel administrativo:', resultado.erro);
            atualizarContadores([]);
            renderizarEstadoAdmin(listaPendentes, resultado.erro, true);
            renderizarEstadoAdmin(listaAprovados, resultado.erro, true);
            return;
        }

        const todosPostos = Array.isArray(resultado.dados) ? resultado.dados : [];
        atualizarContadores(todosPostos);
        carregarListaPendentes(todosPostos);
        carregarListaAprovados(todosPostos);
    } catch (erro) {
        const msg = (erro && erro.message) ? erro.message : 'Erro inesperado ao carregar os pontos.';
        console.error('Erro ao carregar painel administrativo:', erro);
        atualizarContadores([]);
        renderizarEstadoAdmin(listaPendentes, msg, true);
        renderizarEstadoAdmin(listaAprovados, msg, true);
    } finally {
        carregandoAdmin = false;
    }
}

window.addEventListener('hidratabel:admin-autorizado', function() {
    carregarDadosAdmin();
});

if (window.__hidratabelAdminAutorizado) {
    carregarDadosAdmin();
}

// Atualizar contadores
function atualizarContadores(todosPostos) {
    const pendentes = todosPostos.filter(p => p.status === 'pendente').length;
    const aprovados = todosPostos.filter(p => p.status === 'aprovado').length;
    const total = todosPostos.length;
    
    // Animar números
    animarNumero(document.getElementById('count-pendentes'), pendentes);
    animarNumero(document.getElementById('count-aprovados'), aprovados);
    animarNumero(document.getElementById('count-total'), total);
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

// Carregar lista de postos pendentes
function carregarListaPendentes(todosPostos) {
    const container = document.getElementById('lista-pendentes');
    if (!container) return;
    
    const postos = todosPostos.filter(p => p.status === 'pendente');
    
    if (postos.length === 0) {
        renderizarEstadoAdmin(container, 'Nenhum posto pendente de aprovação no momento.');
        return;
    }
    
    container.innerHTML = postos.map(posto => {
        const tipoTexto = posto.tipo ? posto.tipo.charAt(0).toUpperCase() + posto.tipo.slice(1) : 'Outro';
        const horarioTexto = formatarHorarioPosto(posto.horario_abertura, posto.horario_fechamento);
        const badgesAcessibilidade = formatarBadgesAcessibilidade(posto.acessibilidade);
        return `
        <div class="admin-item-moderno">
            <div class="admin-item-info-moderno">
                <h4>${escapeHtml(posto.nome)}</h4>
                <p>${obterIconeSvg('pin', 15)}<span>${escapeHtml(posto.endereco)}</span></p>
                <p>${obterIconeSvg('bairro', 15)}<span>${escapeHtml(posto.bairro)}</span></p>
                <p>${obterIconeSvg('gota', 15)}<span>Tipo: ${escapeHtml(tipoTexto)}</span></p>
                ${horarioTexto ? `<p>${obterIconeSvg('relogio', 15)}<span>Horário: ${escapeHtml(horarioTexto)}</span></p>` : ''}
                <p>${obterIconeSvg('pin', 15)}<span>Coordenadas: ${escapeHtml(posto.lat)}, ${escapeHtml(posto.lng)}</span></p>
                ${posto.observacao ? `<p>${obterIconeSvg('nota', 15)}<span>${escapeHtml(posto.observacao)}</span></p>` : ''}
                ${badgesAcessibilidade}
                <p style="font-size: 12px; color: var(--gray-400); margin-top: 10px;">Cadastrado em: ${new Date(posto.criado_em).toLocaleDateString('pt-BR')} às ${new Date(posto.criado_em).toLocaleTimeString('pt-BR')}</p>
            </div>
            <div class="admin-item-actions-moderno">
                <button class="btn-aprovar-moderno" data-id="${escapeHtml(posto.id)}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    Aprovar
                </button>
                <button class="btn-rejeitar-moderno" data-id="${escapeHtml(posto.id)}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                    Rejeitar
                </button>
            </div>
        </div>
    `;
    }).join('');

    if (!container.dataset.delegated) {
        container.addEventListener('click', function(e) {
            const btnAprovar = e.target.closest('.btn-aprovar-moderno');
            if (btnAprovar) {
                aprovarPostoAdmin(btnAprovar.getAttribute('data-id'), btnAprovar);
                return;
            }
            const btnRejeitar = e.target.closest('.btn-rejeitar-moderno');
            if (btnRejeitar) {
                rejeitarPostoAdmin(btnRejeitar.getAttribute('data-id'), btnRejeitar);
            }
        });
        container.dataset.delegated = 'true';
    }
}

// Carregar lista de postos aprovados
function carregarListaAprovados(todosPostos) {
    const container = document.getElementById('lista-aprovados');
    if (!container) return;
    
    const aprovados = todosPostos.filter(p => p.status === 'aprovado');
    
    if (aprovados.length === 0) {
        renderizarEstadoAdmin(container, 'Nenhum posto aprovado cadastrado ainda.');
        return;
    }
    
    container.innerHTML = aprovados.map(posto => {
        const tipoTexto = posto.tipo ? posto.tipo.charAt(0).toUpperCase() + posto.tipo.slice(1) : 'Outro';
        const horarioTexto = formatarHorarioPosto(posto.horario_abertura, posto.horario_fechamento);
        const badgesAcessibilidade = formatarBadgesAcessibilidade(posto.acessibilidade);
        return `
        <div class="admin-item-moderno">
            <div class="admin-item-info-moderno">
                <h4>${escapeHtml(posto.nome)}</h4>
                <p>${obterIconeSvg('pin', 15)}<span>${escapeHtml(posto.endereco)}</span></p>
                <p>${obterIconeSvg('bairro', 15)}<span>${escapeHtml(posto.bairro)}</span></p>
                <p>${obterIconeSvg('gota', 15)}<span>Tipo: ${escapeHtml(tipoTexto)}</span></p>
                ${horarioTexto ? `<p>${obterIconeSvg('relogio', 15)}<span>Horário: ${escapeHtml(horarioTexto)}</span></p>` : ''}
                ${badgesAcessibilidade}
                <p style="font-size: 12px; color: var(--gray-400); margin-top: 10px;">Cadastrado em: ${new Date(posto.criado_em).toLocaleDateString('pt-BR')} às ${new Date(posto.criado_em).toLocaleTimeString('pt-BR')}</p>
            </div>
        </div>
    `;
    }).join('');
}

// Aprovar posto
async function aprovarPostoAdmin(id, btn) {
    if (!confirm('Deseja aprovar este posto? Ele aparecerá no mapa público.')) return;

    const btnOriginal = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Aprovando...';
    }

    try {
        const resultado = await aprovarPosto(id);

        if (resultado.sucesso) {
            alert('Posto aprovado com sucesso!');
            await carregarDadosAdmin();
        } else {
            alert('Erro ao aprovar posto: ' + resultado.erro);
        }
    } finally {
        if (btn && btn.isConnected) {
            btn.disabled = false;
            btn.innerHTML = btnOriginal;
        }
    }
}

// Rejeitar posto
async function rejeitarPostoAdmin(id, btn) {
    if (!confirm('Deseja rejeitar este posto? Ele não aparecerá no mapa.')) return;

    const btnOriginal = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Rejeitando...';
    }

    try {
        const resultado = await rejeitarPosto(id);

        if (resultado.sucesso) {
            alert('Posto rejeitado com sucesso!');
            await carregarDadosAdmin();
        } else {
            alert('Erro ao rejeitar posto: ' + resultado.erro);
        }
    } finally {
        if (btn && btn.isConnected) {
            btn.disabled = false;
            btn.innerHTML = btnOriginal;
        }
    }
}
