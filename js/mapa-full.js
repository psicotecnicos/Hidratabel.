// Variáveis globais
let mapa = null;
let marcadoresLayer = null;
const marcadoresPorChave = new Map();
let marcadorUsuario = null;
let marcadorBusca = null;
let sugestoesAbortController = null;
let filtroFrameId = null;
let viewportRenderTimer = null;
let postosAtuais = [];
let postosFiltradosAtuais = [];
let usuarioLocalizacao = null;
let temperaturaAtual = null;

const CACHE_TEMP_KEY = 'hidratabel_temp_belem_v1';
const CACHE_TEMP_TTL_MS = 600000; // 10 minutos

// Coordenadas de Belém-PA
const BELEM_LAT = -1.4558;
const BELEM_LNG = -48.4902;

// Inicializar mapa quando a página carregar
document.addEventListener('DOMContentLoaded', function() {
    inicializarMapa();
    configurarEventos();
    aplicarFiltrosDaUrl();
    carregarPostos();
    configurarBuscaGeocoding();

    if ('requestIdleCallback' in window) {
        requestIdleCallback(function() {
            verificarTemperatura();
        }, { timeout: 1500 });
    } else {
        setTimeout(verificarTemperatura, 600);
    }
});

function agendarRenderViewport() {
    if (viewportRenderTimer) clearTimeout(viewportRenderTimer);
    viewportRenderTimer = setTimeout(function() {
        viewportRenderTimer = null;
        renderizarMarcadoresVisiveis();
    }, 120);
}

// Inicializar mapa Leaflet limitado à Região Metropolitana de Belém e Ananindeua
function inicializarMapa() {
    const mapaEl = document.getElementById('mapa');
    if (!mapaEl || typeof L === 'undefined') return;

    mapa = L.map('mapa', {
        maxBounds: RMB_BOUNDS,
        maxBoundsViscosity: 1.0,
        minZoom: RMB_MIN_ZOOM,
        maxZoom: 21,
        preferCanvas: true,
        zoomSnap: 0.5,
        zoomDelta: 0.5,
        wheelPxPerZoomLevel: 120,
        wheelDebounceTime: 60,
        zoomAnimationThreshold: 4,
        fadeAnimation: false,
        inertia: true,
        inertiaDeceleration: 3000
    }).setView([BELEM_LAT, BELEM_LNG], 13);
    
    // Adicionar camada de mapa conforme tema (CartoDB Voyager no claro, Positron no escuro)
    conectarCamadaMapaPorTema(mapa);
    marcadoresLayer = L.layerGroup().addTo(mapa);

    requestAnimationFrame(function() {
        if (mapa) mapa.invalidateSize({ animate: false });
    });

    // Atualizar apenas marcadores visíveis ao finalizar movimentação/zoom (nunca frame a frame)
    mapa.on('moveend zoomend', agendarRenderViewport);

    document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'visible' && mapa) {
            mapa.invalidateSize({ animate: false });
        }
    });

    let resizeFrame = null;
    window.addEventListener('resize', function() {
        if (resizeFrame) cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(function() {
            resizeFrame = null;
            if (mapa) mapa.invalidateSize({ animate: false });
        });
    }, { passive: true });

    window.addEventListener('orientationchange', function() {
        setTimeout(function() {
            if (mapa) mapa.invalidateSize({ animate: false });
        }, 180);
    }, { passive: true });
}

// Configurar busca com geocoding Nominatim
function configurarBuscaGeocoding() {
    const inputBusca = document.getElementById('busca-endereco');
    const sugestoesContainer = document.getElementById('sugestoes-busca');
    let debounceTimer;
    
    if (!inputBusca || !sugestoesContainer) return;
    
    // Autocomplete ao digitar
    inputBusca.addEventListener('input', function() {
        const termo = this.value.trim();
        
        clearTimeout(debounceTimer);
        
        if (termo.length < 3) {
            sugestoesContainer.classList.remove('show');
            return;
        }
        
        debounceTimer = setTimeout(() => {
            buscarSugestoesEndereco(termo);
        }, 400);
    });

    // Delegação de evento de clique nas sugestões (evita re-anexar listeners a cada busca)
    sugestoesContainer.addEventListener('click', function(e) {
        const item = e.target.closest('.sugestao-item[data-lat]');
        if (!item) return;

        const lat = parseFloat(item.getAttribute('data-lat'));
        const lon = parseFloat(item.getAttribute('data-lon'));
        const display = item.getAttribute('data-display') || '';

        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

        inputBusca.value = formatarEndereco(display);
        sugestoesContainer.classList.remove('show');

        mapa.setView([lat, lon], 16);

        if (marcadorBusca) {
            mapa.removeLayer(marcadorBusca);
        }
        marcadorBusca = L.marker([lat, lon]).addTo(mapa);
        marcadorBusca.bindPopup(`<strong>${escapeHtml(formatarEndereco(display))}</strong>`).openPopup();
    });
    
    // Fechar sugestões ao clicar fora
    document.addEventListener('click', function(e) {
        if (!inputBusca.contains(e.target) && !sugestoesContainer.contains(e.target)) {
            sugestoesContainer.classList.remove('show');
        }
    });
    
    // Buscar ao pressionar Enter
    inputBusca.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            buscarEndereco(this.value.trim());
            sugestoesContainer.classList.remove('show');
        }
    });
    
    // Botão de busca
    const btnBuscar = document.getElementById('btn-buscar-endereco');
    if (btnBuscar) {
        btnBuscar.addEventListener('click', function() {
            buscarEndereco(inputBusca.value.trim());
            sugestoesContainer.classList.remove('show');
        });
    }
}

// Buscar sugestões de endereço usando Nominatim API (cancela requisição anterior em voo)
async function buscarSugestoesEndereco(termo) {
    const sugestoesContainer = document.getElementById('sugestoes-busca');

    if (sugestoesAbortController) {
        sugestoesAbortController.abort();
    }
    sugestoesAbortController = new AbortController();
    
    try {
        // Limitar busca à Região Metropolitana de Belém e Ananindeua
        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(termo)}&limit=5&countrycodes=br&viewbox=${RMB_VIEWBOX}&bounded=1`,
            { signal: sugestoesAbortController.signal }
        );
        if (!response.ok) throw new Error('Erro HTTP ' + response.status);
        
        const dados = await response.json();
        
        if (dados.length === 0) {
            sugestoesContainer.innerHTML = '<div class="sugestao-item">Nenhum resultado encontrado</div>';
        } else {
            sugestoesContainer.innerHTML = dados.map(item => `
                <div class="sugestao-item" data-lat="${escapeHtml(item.lat)}" data-lon="${escapeHtml(item.lon)}" data-display="${escapeHtml(item.display_name)}">
                    <div class="endereco">${escapeHtml(formatarEndereco(item.display_name))}</div>
                    <div class="detalhes">${escapeHtml(item.display_name)}</div>
                </div>
            `).join('');
        }
        
        sugestoesContainer.classList.add('show');
    } catch (erro) {
        if (erro.name === 'AbortError') return;
        console.error('Erro ao buscar sugestões:', erro);
    }
}

// Buscar endereço específico
async function buscarEndereco(termo) {
    if (!termo) return;
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(termo)}&limit=1&countrycodes=br&viewbox=${RMB_VIEWBOX}&bounded=1`
        );
        if (!response.ok) throw new Error('Erro HTTP ' + response.status);
        
        const dados = await response.json();
        
        if (dados.length > 0) {
            const lat = parseFloat(dados[0].lat);
            const lon = parseFloat(dados[0].lon);
            
            mapa.setView([lat, lon], 16);
            
            if (marcadorBusca) {
                mapa.removeLayer(marcadorBusca);
            }
            marcadorBusca = L.marker([lat, lon]).addTo(mapa);
            marcadorBusca.bindPopup(`<strong>${escapeHtml(formatarEndereco(dados[0].display_name))}</strong>`).openPopup();
        } else {
            alert('Endereço não encontrado em Belém ou Ananindeua. Tente ser mais específico.');
        }
    } catch (erro) {
        console.error('Erro ao buscar endereço:', erro);
        alert('Erro ao buscar endereço. Tente novamente.');
    }
}

// Formatar endereço para exibição
function formatarEndereco(display) {
    const partes = display.split(',');
    if (partes.length > 3) {
        return partes.slice(0, 3).join(',') + '...';
    }
    return display;
}

// Calcular distância entre dois pontos (em km)
function calcularDistancia(lat1, lon1, lat2, lon2) {
    const R = 6371; // Raio da Terra em km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// Formatar distância para exibição
function formatarDistancia(distancia) {
    if (distancia < 1) {
        return `${(distancia * 1000).toFixed(0)}m`;
    }
    return `${distancia.toFixed(1)}km`;
}

// Aplicar atalhos de filtro recebidos via query string (ex: links do rodapé)
function aplicarFiltrosDaUrl() {
    const params = new URLSearchParams(window.location.search);
    const tipo = params.get('tipo');
    if (tipo === 'bebedouro' || tipo === 'chafariz') {
        const pills = document.querySelectorAll('.filter-pill-vertical');
        pills.forEach(p => p.classList.remove('active'));
        const pillAlvo = document.querySelector(`.filter-pill-vertical[data-tipo="${tipo}"]`);
        if (pillAlvo) pillAlvo.classList.add('active');
    }

    if (params.get('acessivel') === '1') {
        const filtroRampa = document.getElementById('filtro-rampa');
        if (filtroRampa) filtroRampa.checked = true;
    }
}

// Carregar postos do Supabase
async function carregarPostos() {
    postosAtuais = await buscarPostosAprovados();
    aplicarFiltros();
}

function criarConteudoPopupPosto(posto, lat, lng) {
    let distanciaTexto = '';
    if (usuarioLocalizacao) {
        const distancia = calcularDistancia(
            usuarioLocalizacao.lat, usuarioLocalizacao.lng,
            lat, lng
        );
        distanciaTexto = `<p class="popup-info-row popup-distance">${obterIconeSvg('pin', 15)}<span>${formatarDistancia(distancia)} de você</span></p>`;
    }

    const tipoTexto = posto.tipo ? posto.tipo.charAt(0).toUpperCase() + posto.tipo.slice(1) : 'Outro';
    const horarioTexto = formatarHorarioPosto(posto.horario_abertura, posto.horario_fechamento);
    const badgesAcessibilidade = formatarBadgesAcessibilidade(posto.acessibilidade);
    const rotaUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(lat + ',' + lng);

    return `
        <div class="popup-card">
            <h3 class="popup-title">${escapeHtml(posto.nome)}</h3>
            <p class="popup-info-row">${obterIconeSvg('pin', 15)}<span><strong>Endereço:</strong> ${escapeHtml(posto.endereco)}</span></p>
            <p class="popup-info-row">${obterIconeSvg('bairro', 15)}<span><strong>Bairro:</strong> ${escapeHtml(posto.bairro)}</span></p>
            <p class="popup-info-row">${obterIconeSvg('gota', 15)}<span><strong>Tipo:</strong> ${escapeHtml(tipoTexto)}</span></p>
            ${horarioTexto ? `<p class="popup-info-row">${obterIconeSvg('relogio', 15)}<span><strong>Horário:</strong> ${escapeHtml(horarioTexto)}</span></p>` : ''}
            ${distanciaTexto}
            ${posto.observacao ? `<p class="popup-info-row popup-obs">${obterIconeSvg('nota', 15)}<span>${escapeHtml(posto.observacao)}</span></p>` : ''}
            ${badgesAcessibilidade}
            <a href="${rotaUrl}" target="_blank" rel="noopener noreferrer" class="btn-como-chegar">${obterIconeSvg('rota', 15)}<span>Como chegar</span></a>
        </div>
    `;
}

// Atualizar marcadores no mapa (apenas área visível via Canvas)
function atualizarMarcadores(postos) {
    postosFiltradosAtuais = Array.isArray(postos) ? postos : [];
    renderizarMarcadoresVisiveis();
}

const iconesMarcadorCache = {};
let iconeUsuarioCache = null;

function obterIconeMarcador(tipo) {
    const chave = tipo === 'bebedouro' || tipo === 'chafariz' ? tipo : 'outro';
    if (iconesMarcadorCache[chave]) {
        return iconesMarcadorCache[chave];
    }

    let html = '';
    if (chave === 'chafariz') {
        html = '<div class="hb-marker-pin hb-marker-chafariz"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M12 4v4"/></svg></div>';
    } else {
        const classeTipo = chave === 'bebedouro' ? 'hb-marker-bebedouro' : 'hb-marker-outro';
        html = `<div class="hb-marker-pin ${classeTipo}"><svg width="14" height="14" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 6C18 6 10.5 15.2 10.5 21.4C10.5 25.6 13.9 29 18 29C22.1 29 25.5 25.6 25.5 21.4C25.5 15.2 18 6 18 6Z" fill="#FFFFFF"/></svg></div>`;
    }

    iconesMarcadorCache[chave] = L.divIcon({
        className: 'hb-marker-icon',
        html: html,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14]
    });
    return iconesMarcadorCache[chave];
}

function obterIconeUsuario() {
    if (iconeUsuarioCache) {
        return iconeUsuarioCache;
    }
    iconeUsuarioCache = L.divIcon({
        className: 'hb-marker-icon',
        html: '<div class="hb-marker-user"><span class="hb-marker-user-dot"></span></div>',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -12]
    });
    return iconeUsuarioCache;
}

function renderizarMarcadoresVisiveis(forcarChave = null) {
    if (!marcadoresLayer || !mapa) return;

    marcadoresLayer.clearLayers();
    marcadoresPorChave.clear();

    const limitesVisiveis = mapa.getBounds().pad(0.25);

    postosFiltradosAtuais.forEach(posto => {
        const lat = Number(posto.lat);
        const lng = Number(posto.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const chave = `${lat.toFixed(6)},${lng.toFixed(6)}`;
        if (!limitesVisiveis.contains([lat, lng]) && chave !== forcarChave) {
            return;
        }

        const marcador = L.marker([lat, lng], {
            icon: obterIconeMarcador(posto.tipo)
        });

        // Popup montado sob demanda apenas ao clicar no pino
        marcador.bindPopup(() => criarConteudoPopupPosto(posto, lat, lng));

        marcador.addTo(marcadoresLayer);
        marcadoresPorChave.set(chave, marcador);
    });
}

// Atualizar lista de postos próximos na sidebar
function atualizarListaPostosProximos(postos) {
    const container = document.getElementById('lista-postos-proximos');
    if (!container) return;
    
    if (postos.length === 0) {
        container.innerHTML = '<p class="loading-text">Nenhum posto encontrado para os filtros selecionados.</p>';
        return;
    }
    
    // Calcular distâncias se tiver localização do usuário
    let postosComDistancia = postos;
    if (usuarioLocalizacao) {
        postosComDistancia = postos.map(posto => ({
            ...posto,
            distancia: calcularDistancia(
                usuarioLocalizacao.lat, usuarioLocalizacao.lng,
                posto.lat, posto.lng
            )
        })).sort((a, b) => a.distancia - b.distancia);
    }
    
    container.innerHTML = postosComDistancia.map(posto => {
        const distanciaTexto = usuarioLocalizacao 
            ? `<span class="distancia">${formatarDistancia(posto.distancia)}</span>`
            : '';
        const tipoTexto = posto.tipo ? posto.tipo.charAt(0).toUpperCase() + posto.tipo.slice(1) : 'Outro';
        const horarioTexto = formatarHorarioPosto(posto.horario_abertura, posto.horario_fechamento);
        const badgesAcessibilidade = formatarBadgesAcessibilidade(posto.acessibilidade);
        
        return `
            <div class="posto-sidebar-item" data-lat="${escapeHtml(posto.lat)}" data-lng="${escapeHtml(posto.lng)}">
                <h4>${escapeHtml(posto.nome)}</h4>
                <p class="info">${obterIconeSvg('pin', 14)}<span>${escapeHtml(posto.endereco)}</span></p>
                <p class="info">${obterIconeSvg('bairro', 14)}<span>${escapeHtml(posto.bairro)}</span></p>
                <p class="info">${obterIconeSvg('gota', 14)}<span>${escapeHtml(tipoTexto)}</span></p>
                ${horarioTexto ? `<p class="info">${obterIconeSvg('relogio', 14)}<span>${escapeHtml(horarioTexto)}</span></p>` : ''}
                ${badgesAcessibilidade}
                ${distanciaTexto}
            </div>
        `;
    }).join('');
}

// Obter cor por tipo de posto
function getCorPorTipo(tipo) {
    switch(tipo) {
        case 'bebedouro':
            return '#0061FF';
        case 'chafariz':
            return '#10B981';
        default:
            return '#52525B';
    }
}

function agendarFiltros() {
    if (filtroFrameId) cancelAnimationFrame(filtroFrameId);
    filtroFrameId = requestAnimationFrame(function() {
        filtroFrameId = null;
        aplicarFiltros();
    });
}

// Configurar eventos
function configurarEventos() {
    // Filtros por tipo
    const filterPills = document.querySelectorAll('.filter-pill-vertical');
    filterPills.forEach(pill => {
        pill.addEventListener('click', function() {
            filterPills.forEach(p => p.classList.remove('active'));
            this.classList.add('active');
            agendarFiltros();
        });
    });
    
    // Filtros de acessibilidade
    const filtroAcessibilidade = document.querySelectorAll('input[data-acessibilidade]');
    filtroAcessibilidade.forEach(checkbox => {
        checkbox.addEventListener('change', agendarFiltros);
    });
    
    // Botão de localização
    const btnLocalizacao = document.getElementById('btn-minha-localizacao');
    if (btnLocalizacao) {
        btnLocalizacao.addEventListener('click', obterLocalizacao);
    }

    // Recolher/expandir filtros no mobile
    const btnToggleFiltros = document.getElementById('btn-toggle-filtros');
    const sidebar = document.querySelector('.mapa-sidebar');
    if (btnToggleFiltros && sidebar) {
        btnToggleFiltros.addEventListener('click', function() {
            const aberto = sidebar.classList.toggle('is-filters-open');
            btnToggleFiltros.setAttribute('aria-expanded', aberto ? 'true' : 'false');
            btnToggleFiltros.textContent = aberto ? 'Ocultar filtros' : 'Filtros e lista';
            requestAnimationFrame(function() {
                if (mapa) mapa.invalidateSize({ animate: false });
            });
        });
    }

    // Delegação de clique na lista de postos próximos (busca O(1) no Map)
    const listaProximos = document.getElementById('lista-postos-proximos');
    if (listaProximos) {
        listaProximos.addEventListener('click', function(e) {
            const item = e.target.closest('.posto-sidebar-item');
            if (!item) return;

            const lat = parseFloat(item.getAttribute('data-lat'));
            const lng = parseFloat(item.getAttribute('data-lng'));
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

            mapa.setView([lat, lng], 17, { animate: true });
            const chave = `${lat.toFixed(6)},${lng.toFixed(6)}`;
            let marcador = marcadoresPorChave.get(chave);
            if (!marcador) {
                renderizarMarcadoresVisiveis(chave);
                marcador = marcadoresPorChave.get(chave);
            }
            if (marcador) {
                marcador.openPopup();
            }
        });
    }
}

// Aplicar filtros combinados (tipo + acessibilidade)
async function aplicarFiltros() {
    const tipoAtivo = document.querySelector('.filter-pill-vertical.active');
    const tipo = tipoAtivo ? tipoAtivo.getAttribute('data-tipo') : 'todos';
    
    const filtrosAcessibilidade = [];
    document.querySelectorAll('input[data-acessibilidade]:checked').forEach(checkbox => {
        filtrosAcessibilidade.push(checkbox.getAttribute('data-acessibilidade'));
    });
    
    let postosFiltrados = postosAtuais;
    
    // Filtrar por tipo
    if (tipo !== 'todos') {
        postosFiltrados = postosFiltrados.filter(p => p.tipo === tipo);
    }
    
    // Filtrar por acessibilidade
    if (filtrosAcessibilidade.length > 0) {
        postosFiltrados = postosFiltrados.filter(p => {
            const acessibilidadePosto = Array.isArray(p.acessibilidade) ? p.acessibilidade : [];
            return filtrosAcessibilidade.every(filtro => acessibilidadePosto.includes(filtro));
        });
    }
    
    atualizarMarcadores(postosFiltrados);
    atualizarListaPostosProximos(postosFiltrados);
}

// Obter localização do usuário
function obterLocalizacao() {
    if (!navigator.geolocation) {
        alert('Geolocalização não é suportada pelo seu navegador.');
        return;
    }
    
    const btn = document.getElementById('btn-minha-localizacao');
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s-8-4-8-10V5l8-3 8 3v7c0 6-8 10-8 10z"/></svg> Buscando...';
    
    navigator.geolocation.getCurrentPosition(
        function(posicao) {
            const lat = posicao.coords.latitude;
            const lng = posicao.coords.longitude;

            if (!estaNaRegiaoMetropolitana(lat, lng)) {
                alert('Sua localização atual está fora da Região Metropolitana de Belém e Ananindeua.');
                btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s-8-4-8-10V5l8-3 8 3v7c0 6-8 10-8 10z"/></svg> Minha Localização';
                return;
            }
            
            usuarioLocalizacao = { lat, lng };
            
            // Centralizar mapa na localização do usuário
            mapa.setView([lat, lng], 15);
            
            // Substituir marcador da localização do usuário se já existir
            if (marcadorUsuario) {
                mapa.removeLayer(marcadorUsuario);
            }
            marcadorUsuario = L.marker([lat, lng], {
                icon: obterIconeUsuario(),
                zIndexOffset: 500
            }).addTo(mapa);
            
            marcadorUsuario.bindPopup(`<div class="popup-user-loc">${obterIconeSvg('pin', 16)}<span>Você está aqui!</span></div>`).openPopup();
            
            // Atualizar lista e marcadores mantendo filtros ativos e o marcador do usuário
            aplicarFiltros();
            
            btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s-8-4-8-10V5l8-3 8 3v7c0 6-8 10-8 10z"/></svg> Minha Localização';
        },
        function(erro) {
            console.error('Erro ao obter localização:', erro);
            alert('Não foi possível obter sua localização. Verifique as permissões do navegador.');
            btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s-8-4-8-10V5l8-3 8 3v7c0 6-8 10-8 10z"/></svg> Minha Localização';
        }
    );
}

// Verificar temperatura usando Open-Meteo API (com cache de 10 minutos)
async function verificarTemperatura() {
    try {
        const bruto = sessionStorage.getItem(CACHE_TEMP_KEY);
        if (bruto) {
            const cache = JSON.parse(bruto);
            if (cache && typeof cache.temp === 'number' && (Date.now() - cache.ts) < CACHE_TEMP_TTL_MS) {
                temperaturaAtual = cache.temp;
                if (temperaturaAtual >= 35) {
                    mostrarAlertaCalor(temperaturaAtual);
                }
                return;
            }
        }
    } catch (erro) {
        // Ignora erro de acesso ao sessionStorage
    }

    try {
        const response = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${BELEM_LAT}&longitude=${BELEM_LNG}&current=temperature_2m&timezone=America%2FBelem`
        );
        if (!response.ok) return;
        
        const dados = await response.json();
        
        if (dados.current && typeof dados.current.temperature_2m === 'number') {
            temperaturaAtual = dados.current.temperature_2m;

            try {
                sessionStorage.setItem(CACHE_TEMP_KEY, JSON.stringify({ ts: Date.now(), temp: temperaturaAtual }));
            } catch (erro) {
                // Ignora limite de armazenamento
            }
            
            // Mostrar alerta se temperatura >= 35°C
            if (temperaturaAtual >= 35) {
                mostrarAlertaCalor(temperaturaAtual);
            }
        }
    } catch (erro) {
        console.error('Erro ao verificar temperatura:', erro);
    }
}

// Mostrar alerta de calor extremo
function mostrarAlertaCalor(temperatura) {
    const alerta = document.getElementById('alerta-calor');
    const temperaturaInfo = document.getElementById('temperatura-info');
    
    if (alerta && temperaturaInfo) {
        temperaturaInfo.textContent = `Temperatura atual: ${temperatura.toFixed(1)}°C`;
        alerta.style.display = 'block';
    }
}

// Fechar alerta de calor
function fecharAlertaCalor() {
    const alerta = document.getElementById('alerta-calor');
    if (alerta) {
        alerta.style.display = 'none';
    }
}
