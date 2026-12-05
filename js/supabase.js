// CONFIGURAÇÃO DO SUPABASE
const SUPABASE_URL = 'https://ncqiauheunagnjllcjpg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_7rgOGucC14xpxt1RQKA4sA__7a59QKM';

// E-mails autorizados como administradores/moderadores (além de role: 'admin' no Supabase)
const ADMIN_EMAILS = [
    'luisfilocreao@gmail.com'
];

// Chave da API CARTO Basemaps (tiles do mapa)
const CARTO_API_KEY = 'cb1_5ll8_1_c165db067016382b178f74b0';

// Limites geográficos da Região Metropolitana de Belém e Ananindeua
const RMB_BOUNDS = [
    [-1.58, -48.62], // Sudoeste (Belém Sul / Baía do Guajará)
    [-1.08, -48.22]  // Nordeste (Mosqueiro / Ananindeua / Marituba)
];
const RMB_MIN_ZOOM = 11;
const RMB_VIEWBOX = '-48.62,-1.08,-48.22,-1.58'; // left,top,right,bottom para Nominatim

// Inicializar cliente Supabase com validação segura
let supabaseClient = null;
if (
    window.supabase &&
    typeof window.supabase.createClient === 'function' &&
    /^https?:\/\//i.test(SUPABASE_URL) &&
    SUPABASE_KEY &&
    SUPABASE_KEY !== 'SUA_CHAVE_ANONIMA_DO_SUPABASE_AQUI'
) {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
} else {
    console.warn('Cliente Supabase indisponível. Verifique o carregamento da biblioteca.');
}

function detectarRecuperacaoNaUrl() {
    try {
        const hash = String((window.location && window.location.hash) || '');
        const search = String((window.location && window.location.search) || '');
        return /type=recovery/i.test(hash) || /type=recovery/i.test(search);
    } catch (erro) {
        return false;
    }
}

function redirecionarParaRedefinicaoSeNecessario() {
    const temAuthView = typeof document !== 'undefined' && typeof document.getElementById === 'function' && Boolean(document.getElementById('auth-guest-view'));
    const estaNaLogin = temAuthView ||
        /\/login(?:\.html)?$/i.test(String((window.location && window.location.pathname) || ''));
    if (estaNaLogin) return false;
    const qs = (window.location && window.location.search) || '';
    const hash = (window.location && window.location.hash) || '';
    const destino = 'login.html' + (qs || '?type=recovery') + hash;
    if (window.location && typeof window.location.replace === 'function') {
        window.location.replace(destino);
    }
    return true;
}

if (detectarRecuperacaoNaUrl()) {
    window.__hidratabelPasswordRecovery = true;
    redirecionarParaRedefinicaoSeNecessario();
}

// Verificar de forma síncrona se o usuário possui perfil de administrador
function usuarioEhAdmin(user) {
    if (!user) return false;
    if (user.app_metadata && user.app_metadata.role === 'admin') return true;
    if (user.user_metadata && user.user_metadata.role === 'admin') return true;

    const email = String(user.email || '').trim().toLowerCase();
    if (!email) return false;

    return ADMIN_EMAILS.some(function(item) {
        return String(item || '').trim().toLowerCase() === email;
    });
}

// Verificar permissão de administrador (metadata/lista local ou tabela perfis no Supabase)
async function verificarUsuarioEhAdmin(user) {
    if (!user) return false;
    if (usuarioEhAdmin(user)) return true;
    if (!supabaseClient) return false;

    try {
        const { data, error } = await supabaseClient
            .from('perfis')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();

        if (error || !data) return false;
        return data.role === 'admin';
    } catch (erro) {
        return false;
    }
}

// Buscar pontos enviados por um usuário específico (Minha Conta)
async function buscarMeusPostos(userId) {
    if (!supabaseClient || !userId) return [];
    try {
        const { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .select('*')
            .eq('user_id', userId)
            .order('criado_em', { ascending: false });

        if (error) throw error;
        return data || [];
    } catch (erro) {
        return [];
    }
}

// Tabela de postos
const TABELA_POSTOS = 'postos';

// Status dos postos
const STATUS_PENDENTE = 'pendente';
const STATUS_APROVADO = 'aprovado';
const STATUS_REJEITADO = 'rejeitado';

const CACHE_POSTOS_KEY = 'hidratabel_postos_aprovados_v1';
const CACHE_POSTOS_TTL_MS = 60000;

function limparCachePostosAprovados() {
    try {
        sessionStorage.removeItem(CACHE_POSTOS_KEY);
    } catch (erro) {
        // Ignora erro caso sessionStorage esteja bloqueado
    }
}

// Função para buscar todos os postos aprovados (com cache curto em sessionStorage)
async function buscarPostosAprovados(forcarAtualizacao = false) {
    if (!supabaseClient) return [];

    if (!forcarAtualizacao) {
        try {
            const bruto = sessionStorage.getItem(CACHE_POSTOS_KEY);
            if (bruto) {
                const cache = JSON.parse(bruto);
                if (cache && Array.isArray(cache.data) && (Date.now() - cache.ts) < CACHE_POSTOS_TTL_MS) {
                    return cache.data;
                }
            }
        } catch (erro) {
            // Ignora cache corrompido ou indisponível
        }
    }

    try {
        const { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .select('*')
            .eq('status', STATUS_APROVADO)
            .order('criado_em', { ascending: false });
        
        if (error) throw error;

        const resultado = data || [];
        try {
            sessionStorage.setItem(CACHE_POSTOS_KEY, JSON.stringify({ ts: Date.now(), data: resultado }));
        } catch (erro) {
            // Ignora limite de armazenamento
        }
        return resultado;
    } catch (erro) {
        console.error('Erro ao buscar postos:', erro);
        return [];
    }
}

// Função para buscar todos os postos (admin)
async function buscarTodosPostos() {
    if (!supabaseClient) return [];
    try {
        const { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .select('*')
            .order('criado_em', { ascending: false });
        
        if (error) throw error;
        return data;
    } catch (erro) {
        console.error('Erro ao buscar todos os postos:', erro);
        return [];
    }
}

// Função para buscar todos os postos retornando mensagem de erro detalhada (admin)
async function buscarTodosPostosDetalhado() {
    if (!supabaseClient) {
        return { dados: [], erro: 'Serviço de banco de dados indisponível no momento.' };
    }
    try {
        const { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .select('*')
            .order('criado_em', { ascending: false });

        if (error) {
            return { dados: [], erro: error.message || 'Erro desconhecido ao consultar postos.' };
        }
        return { dados: Array.isArray(data) ? data : [], erro: null };
    } catch (erro) {
        return { dados: [], erro: (erro && erro.message) ? erro.message : 'Erro inesperado ao consultar postos.' };
    }
}

// Função para inserir novo posto
async function inserirPosto(posto) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de banco de dados indisponível no momento. Recarregue a página e tente novamente.' };
    }
    try {
        const payload = {
            nome: posto.nome,
            endereco: posto.endereco,
            bairro: posto.bairro,
            tipo: posto.tipo,
            lat: parseFloat(posto.lat),
            lng: parseFloat(posto.lng),
            observacao: posto.observacao || null,
            acessibilidade: Array.isArray(posto.acessibilidade) ? posto.acessibilidade : [],
            horario_abertura: posto.horario_abertura || null,
            horario_fechamento: posto.horario_fechamento || null,
            status: STATUS_PENDENTE,
            criado_em: new Date().toISOString()
        };

        try {
            const { data: userData } = await supabaseClient.auth.getUser();
            if (userData && userData.user && userData.user.id) {
                payload.user_id = userData.user.id;
            }
        } catch (erroAuth) {
            // Segue como envio anônimo caso não haja sessão
        }

        let { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .insert([payload]);

        if (error && payload.user_id && /user_id/i.test(String(error.message || ''))) {
            delete payload.user_id;
            const retry = await supabaseClient
                .from(TABELA_POSTOS)
                .insert([payload]);
            data = retry.data;
            error = retry.error;
        }
        
        if (error) throw error;
        return { sucesso: true, data };
    } catch (erro) {
        console.error('Erro ao inserir posto:', erro);
        return { sucesso: false, erro: erro.message };
    }
}

// Função para aprovar posto
async function aprovarPosto(id) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de banco de dados indisponível no momento. Recarregue a página e tente novamente.' };
    }
    try {
        const { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .update({ status: STATUS_APROVADO })
            .eq('id', id);
        
        if (error) throw error;
        limparCachePostosAprovados();
        return { sucesso: true };
    } catch (erro) {
        console.error('Erro ao aprovar posto:', erro);
        return { sucesso: false, erro: erro.message };
    }
}

// Função para rejeitar posto
async function rejeitarPosto(id) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de banco de dados indisponível no momento. Recarregue a página e tente novamente.' };
    }
    try {
        const { data, error } = await supabaseClient
            .from(TABELA_POSTOS)
            .update({ status: STATUS_REJEITADO })
            .eq('id', id);
        
        if (error) throw error;
        limparCachePostosAprovados();
        return { sucesso: true };
    } catch (erro) {
        console.error('Erro ao rejeitar posto:', erro);
        return { sucesso: false, erro: erro.message };
    }
}

// Função para mostrar mensagem
function mostrarMensagem(elementoId, texto, tipo) {
    const elemento = document.getElementById(elementoId);
    if (!elemento) return;
    
    elemento.textContent = texto;
    elemento.className = '';
    elemento.classList.add(`mensagem-${tipo}`);
    elemento.style.display = 'block';
    
    // Esconder após 5 segundos se for sucesso
    if (tipo === 'sucesso') {
        setTimeout(() => {
            elemento.style.display = 'none';
        }, 5000);
    }
}

// Escapar caracteres HTML para prevenir XSS
function escapeHtml(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ICONES_SVG = {
    rampa: '<circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.5 3-2.36 3.5"/><path d="M4.24 14.5a5 5 0 0 0 6.88 6"/><path d="M13.76 17.5a5 5 0 0 0-6.88-6"/>',
    gota: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
    olho: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    banheiro: '<circle cx="8.5" cy="5" r="2"/><path d="M6 20v-5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v5"/><circle cx="16" cy="5" r="2"/><path d="M13.5 14l1.2-2h2.6l1.2 2"/><path d="M15 14v6M17 14v6"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    bairro: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    relogio: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    nota: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13H8"/><path d="M16 17H8"/><path d="M16 13h-2"/>',
    rota: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>'
};

function obterIconeSvg(nome, tamanho = 16, classeExtra = '') {
    const paths = ICONES_SVG[nome] || '';
    const classes = classeExtra ? `ui-icon ${classeExtra}` : 'ui-icon';
    return `<svg class="${classes}" width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

const LABELS_ACESSIBILIDADE = {
    rampa: { label: 'Rampa de acesso', icone: 'rampa' },
    bebedouro_baixo: { label: 'Bebedouro baixo', icone: 'gota' },
    adaptado_deficientes_visuais: { label: 'Deficientes visuais', icone: 'olho' },
    banheiro_acessivel: { label: 'Banheiro acessível', icone: 'banheiro' }
};

// Formatar horário de funcionamento do posto
function formatarHorarioPosto(abertura, fechamento) {
    const ini = abertura ? String(abertura).trim().slice(0, 5) : '';
    const fim = fechamento ? String(fechamento).trim().slice(0, 5) : '';

    if (ini && fim) return `${ini} às ${fim}`;
    if (ini) return `A partir das ${ini}`;
    if (fim) return `Até as ${fim}`;
    return '';
}

// Formatar badges de acessibilidade com ícones SVG e escape HTML
function formatarBadgesAcessibilidade(acessibilidade) {
    if (!Array.isArray(acessibilidade) || acessibilidade.length === 0) return '';

    const badges = acessibilidade
        .filter(Boolean)
        .map(item => {
            const config = LABELS_ACESSIBILIDADE[item];
            const texto = config ? config.label : item;
            const iconeSvg = config ? obterIconeSvg(config.icone, 14) : '';
            return `<span class="acessibilidade-badge">${iconeSvg}${escapeHtml(texto)}</span>`;
        })
        .join('');

    return badges ? `<div class="acessibilidade-badges">${badges}</div>` : '';
}

// Gerenciamento de Tema (Claro / Escuro)
const THEME_STORAGE_KEY = 'hidratabel-theme';

function obterTemaAtual() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function aplicarTema(tema, salvar = false) {
    const ehEscuro = tema === 'dark';
    document.documentElement.setAttribute('data-theme', ehEscuro ? 'dark' : 'light');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        metaTheme.setAttribute('content', ehEscuro ? '#000000' : '#FFFFFF');
    }

    if (salvar) {
        try {
            localStorage.setItem(THEME_STORAGE_KEY, ehEscuro ? 'dark' : 'light');
        } catch (erro) {
            // Ignora erro caso localStorage esteja bloqueado
        }
    }

    document.querySelectorAll('[data-theme-toggle]').forEach(function(btn) {
        btn.setAttribute('aria-pressed', ehEscuro ? 'true' : 'false');
        btn.setAttribute('aria-label', ehEscuro ? 'Ativar tema claro' : 'Ativar tema escuro');
        const label = btn.querySelector('[data-theme-label]');
        if (label) {
            label.textContent = ehEscuro ? 'Modo claro' : 'Modo escuro';
        }
    });

    window.dispatchEvent(new CustomEvent('hidratabel:tema', { detail: { tema: ehEscuro ? 'dark' : 'light' } }));
}

function inicializarSeletorTema() {
    let temaSalvo = null;
    try {
        temaSalvo = localStorage.getItem(THEME_STORAGE_KEY);
    } catch (erro) {
        temaSalvo = null;
    }

    const temaInicial = temaSalvo === 'dark' ? 'dark' : 'light';
    aplicarTema(temaInicial, false);

    document.querySelectorAll('[data-theme-toggle]').forEach(function(btn) {
        if (!btn.dataset.themeBound) {
            btn.addEventListener('click', function() {
                const proximo = obterTemaAtual() === 'dark' ? 'light' : 'dark';
                aplicarTema(proximo, true);
            });
            btn.dataset.themeBound = '1';
        }
    });
}

// Estado sutil da navbar ao rolar (sem sequestrar wheel nem usar blur pesado)
function inicializarNavbarScroll() {
    const header = document.querySelector('.header-moderno');
    if (!header) return;

    let scrollFrame = null;
    function atualizarEstadoHeader() {
        scrollFrame = null;
        header.classList.toggle('is-scrolled', window.scrollY > 24);
    }

    atualizarEstadoHeader();
    window.addEventListener('scroll', function() {
        if (scrollFrame) return;
        scrollFrame = requestAnimationFrame(atualizarEstadoHeader);
    }, { passive: true });
}

// Revelação progressiva e orgânica de seções e cards com disparo único
function inicializarRevelacaoScroll() {
    const elementos = document.querySelectorAll('.reveal');
    if (elementos.length === 0) return;

    const prefereMovimentoReduzido = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefereMovimentoReduzido || typeof IntersectionObserver === 'undefined') {
        elementos.forEach(function(el) {
            el.classList.add('is-visible');
        });
        return;
    }

    const observador = new IntersectionObserver(function(entradas, obs) {
        entradas.forEach(function(entrada) {
            if (entrada.isIntersecting) {
                entrada.target.classList.add('is-visible');
                obs.unobserve(entrada.target);
            }
        });
    }, {
        threshold: 0.12,
        rootMargin: '0px 0px -24px 0px'
    });

    elementos.forEach(function(el) {
        observador.observe(el);
    });
}

// Rolagem suave nativa para o botão "Voltar ao topo"
function inicializarVoltarAoTopo() {
    document.querySelectorAll('[data-back-to-top]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            const prefereMovimentoReduzido = window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({
                top: 0,
                behavior: prefereMovimentoReduzido ? 'auto' : 'smooth'
            });
        });
    });
}

// Logo clicável: rola suavemente ao topo na página inicial ou navega para index.html nas demais
function inicializarLogoInicio() {
    document.querySelectorAll('[data-logo-home]').forEach(function(link) {
        if (link.dataset.logoHomeBound) return;
        link.addEventListener('click', function(e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            const path = String((window.location && window.location.pathname) || '').toLowerCase();
            const estaNaHome = path === '' || path === '/' || path.endsWith('/index.html') || path === 'index.html';
            if (estaNaHome) {
                e.preventDefault();
                const prefereMovimentoReduzido = window.matchMedia &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                window.scrollTo({
                    top: 0,
                    behavior: prefereMovimentoReduzido ? 'auto' : 'smooth'
                });
            }
        });
        link.dataset.logoHomeBound = '1';
    });
}

// Sincronizar links de autenticação ("Entrar" / "Minha Conta") e atalho restrito de moderação
async function sincronizarNavegacaoUsuario(sessaoOpcional) {
    let user = null;

    if (arguments.length > 0) {
        user = sessaoOpcional && sessaoOpcional.user ? sessaoOpcional.user : null;
    } else if (supabaseClient) {
        try {
            const { data } = await supabaseClient.auth.getSession();
            user = data && data.session && data.session.user ? data.session.user : null;
        } catch (erro) {
            user = null;
        }
    }

    const textoAuth = user ? 'Minha Conta' : 'Entrar';
    document.querySelectorAll('[data-auth-link]').forEach(function(link) {
        link.setAttribute('href', 'login.html');
        const label = link.querySelector('[data-auth-label]');
        if (label) {
            label.textContent = textoAuth;
        } else {
            link.textContent = textoAuth;
        }
    });

    const ehAdmin = user ? await verificarUsuarioEhAdmin(user) : false;
    document.querySelectorAll('[data-admin-nav]').forEach(function(el) {
        el.style.display = ehAdmin ? '' : 'none';
    });
}

function inicializarMenuMobile() {
    const headerContent = document.querySelector('.header-content');
    const nav = headerContent ? headerContent.querySelector('.nav-moderno') : null;
    if (!headerContent || !nav || headerContent.querySelector('.btn-menu-mobile')) return;

    const btnMenu = document.createElement('button');
    btnMenu.type = 'button';
    btnMenu.className = 'btn-menu-mobile';
    btnMenu.setAttribute('aria-label', 'Abrir menu de navegação');
    btnMenu.setAttribute('aria-expanded', 'false');
    btnMenu.innerHTML =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<line x1="3" y1="6" x2="21" y2="6"></line>' +
            '<line x1="3" y1="12" x2="21" y2="12"></line>' +
            '<line x1="3" y1="18" x2="21" y2="18"></line>' +
        '</svg>';

    headerContent.insertBefore(btnMenu, nav);

    function fecharMenu() {
        nav.classList.remove('is-open');
        btnMenu.setAttribute('aria-expanded', 'false');
        btnMenu.setAttribute('aria-label', 'Abrir menu de navegação');
    }

    btnMenu.addEventListener('click', function() {
        const aberto = nav.classList.toggle('is-open');
        btnMenu.setAttribute('aria-expanded', aberto ? 'true' : 'false');
        btnMenu.setAttribute('aria-label', aberto ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
    });

    nav.querySelectorAll('a.nav-link').forEach(function(link) {
        link.addEventListener('click', fecharMenu);
    });

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && nav.classList.contains('is-open')) {
            fecharMenu();
        }
    });

    document.addEventListener('click', function(e) {
        if (nav.classList.contains('is-open') && !headerContent.contains(e.target)) {
            fecharMenu();
        }
    });
}

function inicializarInterfaceGlobal() {
    inicializarSeletorTema();
    inicializarNavbarScroll();
    inicializarRevelacaoScroll();
    inicializarVoltarAoTopo();
    inicializarLogoInicio();
    inicializarMenuMobile();
    sincronizarNavegacaoUsuario();
}

if (supabaseClient && supabaseClient.auth && typeof supabaseClient.auth.onAuthStateChange === 'function') {
    supabaseClient.auth.onAuthStateChange(function(event, session) {
        if (event === 'PASSWORD_RECOVERY') {
            window.__hidratabelPasswordRecovery = true;
            if (redirecionarParaRedefinicaoSeNecessario()) {
                return;
            }
        }
        sincronizarNavegacaoUsuario(session);
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarInterfaceGlobal);
} else {
    inicializarInterfaceGlobal();
}

// Tile fallback leve em SVG no padrão claro do mapa para falhas pontuais de rede
const ERROR_TILE_LIGHT_URL = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">' +
    '<rect width="256" height="256" fill="#F4F4F5"/>' +
    '<path d="M0 128H256M128 0V256" stroke="#E4E4E7" stroke-width="1"/>' +
    '</svg>'
);

function registrarRetryTile(camada) {
    // Tentar recarregar 1 vez em falhas transitórias antes de exibir o fallback
    camada.on('tileerror', function(e) {
        const tile = e && e.tile;
        if (!tile || tile.dataset.retried === '1') return;
        tile.dataset.retried = '1';
        const srcOriginal = tile.getAttribute('src');
        if (!srcOriginal || srcOriginal.startsWith('data:')) return;
        setTimeout(function() {
            tile.src = srcOriginal;
        }, 400);
    });
    return camada;
}

// Conectar camada base separada por tema: CartoDB Voyager (claro) e CartoDB Positron (escuro)
function conectarCamadaMapaPorTema(mapaAlvo) {
    const camadaClara = registrarRetryTile(L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`, {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxNativeZoom: 18,
        maxZoom: 21,
        errorTileUrl: ERROR_TILE_LIGHT_URL,
        updateWhenIdle: true,
        updateWhenZooming: false,
        keepBuffer: 2
    }));

    const camadaEscura = registrarRetryTile(L.tileLayer(`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`, {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxNativeZoom: 18,
        maxZoom: 21,
        errorTileUrl: ERROR_TILE_LIGHT_URL,
        updateWhenIdle: true,
        updateWhenZooming: false,
        keepBuffer: 2
    }));

    let camadaAtiva = obterTemaAtual() === 'dark' ? camadaEscura : camadaClara;
    camadaAtiva.addTo(mapaAlvo);

    window.addEventListener('hidratabel:tema', function(e) {
        if (!mapaAlvo) return;
        const temaNovo = e && e.detail ? e.detail.tema : obterTemaAtual();
        const proximaCamada = temaNovo === 'dark' ? camadaEscura : camadaClara;
        if (proximaCamada === camadaAtiva) return;

        if (mapaAlvo.hasLayer(camadaAtiva)) {
            mapaAlvo.removeLayer(camadaAtiva);
        }
        proximaCamada.addTo(mapaAlvo);
        camadaAtiva = proximaCamada;
    });

    return { camadaClara, camadaEscura };
}

// Verificar se coordenadas estão na Região Metropolitana de Belém e Ananindeua
function estaNaRegiaoMetropolitana(lat, lng) {
    return (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= RMB_BOUNDS[0][0] &&
        lat <= RMB_BOUNDS[1][0] &&
        lng >= RMB_BOUNDS[0][1] &&
        lng <= RMB_BOUNDS[1][1]
    );
}
