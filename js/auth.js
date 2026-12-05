// Estado da sessão autenticada
let sessaoUsuario = null;
let saindoManualmente = false;

function ehPaginaAdmin() {
    return Boolean(document.getElementById('conteudo-admin'));
}

function ehPaginaLogin() {
    return Boolean(document.getElementById('auth-guest-view'));
}

function inicializarAuth() {
    if (ehPaginaLogin()) {
        inicializarAbasAuth();
        configurarFormulariosAuth();
    }
    verificarSessao();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarAuth);
} else {
    inicializarAuth();
}

function limparMensagemAuth() {
    const el = document.getElementById('mensagem');
    if (!el) return;
    el.textContent = '';
    el.className = '';
    el.style.display = 'none';
}

function alternarAbaAuth(aba) {
    const ehCadastro = aba === 'cadastro';
    const formLogin = document.getElementById('form-login');
    const formCadastro = document.getElementById('form-cadastro');
    const titulo = document.getElementById('auth-titulo');
    const subtitulo = document.getElementById('auth-subtitulo');

    document.querySelectorAll('[data-auth-tab]').forEach(function(btn) {
        const ativo = btn.getAttribute('data-auth-tab') === aba;
        btn.classList.toggle('active', ativo);
        btn.setAttribute('aria-selected', ativo ? 'true' : 'false');
    });

    if (formLogin) formLogin.style.display = ehCadastro ? 'none' : 'block';
    if (formCadastro) formCadastro.style.display = ehCadastro ? 'block' : 'none';

    if (titulo) {
        titulo.textContent = ehCadastro ? 'Criar conta no HidrataBel' : 'Entrar no HidrataBel';
    }
    if (subtitulo) {
        subtitulo.textContent = ehCadastro
            ? 'Cadastre-se para mapear e acompanhar pontos de água potável'
            : 'Acesse sua conta para cadastrar e acompanhar pontos de água potável';
    }

    limparMensagemAuth();
}

function inicializarAbasAuth() {
    document.querySelectorAll('[data-auth-tab]').forEach(function(btn) {
        if (btn.dataset.tabBound) return;
        btn.addEventListener('click', function() {
            alternarAbaAuth(btn.getAttribute('data-auth-tab'));
        });
        btn.dataset.tabBound = '1';
    });
}

// Verificar sessão do usuário
async function verificarSessao() {
    const verificarLogin = document.getElementById('verificar-login');
    const btnSair = document.getElementById('btn-sair');

    if (!supabaseClient) {
        if (ehPaginaAdmin()) {
            if (btnSair) btnSair.style.display = 'none';
            if (verificarLogin) {
                verificarLogin.className = 'mensagem-neutra';
                verificarLogin.innerHTML = '<p>Serviço de autenticação indisponível no momento. Tente recarregar a página.</p>';
            }
        }
        return;
    }

    try {
        const { data: { session }, error } = await supabaseClient.auth.getSession();
        if (error) throw error;
        sessaoUsuario = session;

        if (typeof sincronizarNavegacaoUsuario === 'function') {
            sincronizarNavegacaoUsuario(session);
        }

        if (ehPaginaAdmin()) {
            await verificarAcessoAdmin();
        } else if (ehPaginaLogin() && session && session.user) {
            const ehAdmin = await verificarUsuarioEhAdmin(session.user);
            await renderizarMinhaConta(session.user, ehAdmin);
        }
    } catch (erro) {
        console.error('Erro ao verificar sessão:', erro);
        if (ehPaginaAdmin()) {
            if (btnSair) btnSair.style.display = 'none';
            if (verificarLogin) {
                verificarLogin.className = 'mensagem-neutra';
                verificarLogin.innerHTML = '<p>Não foi possível validar sua sessão. Tente entrar novamente.</p><a href="login.html" class="btn-primary">Ir para Entrar</a>';
            }
        }
    }
}

// Verificar acesso restrito à página admin
async function verificarAcessoAdmin() {
    const verificarLogin = document.getElementById('verificar-login');
    const conteudoAdmin = document.getElementById('conteudo-admin');
    const btnSair = document.getElementById('btn-sair');

    if (conteudoAdmin) {
        conteudoAdmin.style.display = 'none';
    }

    if (!supabaseClient) {
        if (btnSair) btnSair.style.display = 'none';
        if (verificarLogin) {
            verificarLogin.className = 'mensagem-neutra';
            verificarLogin.innerHTML = '<p>Serviço de autenticação indisponível no momento. Tente recarregar a página.</p>';
            verificarLogin.style.display = 'block';
        }
        return;
    }

    if (!sessaoUsuario || !sessaoUsuario.user) {
        if (btnSair) btnSair.style.display = 'none';
        if (verificarLogin) {
            verificarLogin.innerHTML = '<p>Acesso restrito. Redirecionando para a página de login...</p>';
            verificarLogin.style.display = 'block';
        }
        window.location.replace('login.html');
        return;
    }

    const ehAdmin = await verificarUsuarioEhAdmin(sessaoUsuario.user);
    if (!ehAdmin) {
        if (btnSair) btnSair.style.display = 'none';
        if (verificarLogin) {
            verificarLogin.innerHTML = '<p>Acesso restrito a moderadores autorizados.</p>';
            verificarLogin.style.display = 'block';
        }
        window.location.replace('index.html');
        return;
    }

    if (verificarLogin) {
        verificarLogin.style.display = 'none';
    }
    if (conteudoAdmin) {
        conteudoAdmin.style.display = 'block';
    }
    if (btnSair) {
        btnSair.style.display = 'inline-flex';
    }

    if (typeof carregarDadosAdmin === 'function') {
        carregarDadosAdmin();
    }
}

function traduzirStatusPosto(status) {
    if (status === 'aprovado') return { texto: 'Aprovado', classe: 'aprovado' };
    if (status === 'rejeitado') return { texto: 'Rejeitado', classe: 'rejeitado' };
    return { texto: 'Em análise', classe: 'pendente' };
}

// Exibir painel da conta do usuário logado na página login.html
async function renderizarMinhaConta(user, ehAdmin) {
    const guestView = document.getElementById('auth-guest-view');
    const accountView = document.getElementById('auth-account-view');
    if (!accountView) return;

    if (guestView) guestView.style.display = 'none';
    accountView.style.display = 'block';

    const meta = user.user_metadata || {};
    const nome = meta.nome || (user.email ? user.email.split('@')[0] : 'Colaborador');

    const elNome = document.getElementById('conta-nome');
    const elEmail = document.getElementById('conta-email');
    const elBadge = document.getElementById('conta-badge');
    const btnModeracao = document.getElementById('btn-ir-moderacao');
    const btnSairConta = document.getElementById('btn-sair-conta');
    const listaPostos = document.getElementById('meus-postos-lista');

    if (elNome) elNome.textContent = nome;
    if (elEmail) elEmail.textContent = user.email || '';

    if (elBadge) {
        elBadge.textContent = ehAdmin ? 'Moderador' : 'Membro da Comunidade';
        elBadge.classList.toggle('is-admin', Boolean(ehAdmin));
    }

    if (btnModeracao) {
        btnModeracao.style.display = ehAdmin ? 'inline-flex' : 'none';
    }

    if (btnSairConta && !btnSairConta.dataset.logoutBound) {
        btnSairConta.addEventListener('click', fazerLogout);
        btnSairConta.dataset.logoutBound = '1';
    }

    if (listaPostos && typeof buscarMeusPostos === 'function') {
        const postos = await buscarMeusPostos(user.id);
        if (!postos || postos.length === 0) {
            listaPostos.innerHTML = '<p class="account-empty">Você ainda não enviou nenhum ponto de água.</p>';
        } else {
            listaPostos.innerHTML = postos.map(function(posto) {
                const statusInfo = traduzirStatusPosto(posto.status);
                return (
                    '<div class="account-posto-item">' +
                        '<div class="account-posto-meta">' +
                            '<strong>' + escapeHtml(posto.nome) + '</strong>' +
                            '<span>' + escapeHtml(posto.bairro || posto.endereco || '') + '</span>' +
                        '</div>' +
                        '<span class="status-pill status-' + statusInfo.classe + '">' + statusInfo.texto + '</span>' +
                    '</div>'
                );
            }).join('');
        }
    }
}

function traduzirErroAuth(mensagem) {
    const msg = String(mensagem || '');
    if (/invalid login credentials/i.test(msg)) {
        return 'E-mail ou senha incorretos.';
    }
    if (/email not confirmed/i.test(msg)) {
        return 'Confirme seu e-mail antes de entrar.';
    }
    if (/user already registered/i.test(msg)) {
        return 'Este e-mail já está cadastrado.';
    }
    if (/password should be at least/i.test(msg)) {
        return 'A senha deve ter pelo menos 6 caracteres.';
    }
    return msg || 'Não foi possível concluir a operação.';
}

// Configurar formulários de login e cadastro
function configurarFormulariosAuth() {
    const formLogin = document.getElementById('form-login');
    if (formLogin && !formLogin.dataset.authBound) {
        formLogin.addEventListener('submit', async function(e) {
            e.preventDefault();

            if (!supabaseClient) {
                mostrarMensagem('mensagem', 'Serviço de autenticação indisponível no momento. Tente recarregar a página.', 'info');
                return;
            }

            const email = document.getElementById('email').value.trim();
            const senha = document.getElementById('senha').value;
            const btnSubmit = formLogin.querySelector('button[type="submit"]');
            const btnOriginalHTML = btnSubmit ? btnSubmit.innerHTML : '';

            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Entrando...';
            }

            let resultado;
            try {
                resultado = await fazerLogin(email, senha);
            } finally {
                if (btnSubmit && (!resultado || !resultado.sucesso)) {
                    btnSubmit.disabled = false;
                    btnSubmit.innerHTML = btnOriginalHTML;
                }
            }

            if (resultado && resultado.sucesso) {
                mostrarMensagem('mensagem', 'Login realizado com sucesso! Redirecionando...', 'sucesso');
                const destino = resultado.ehAdmin ? 'admin.html' : 'mapa.html';
                setTimeout(function() {
                    window.location.href = destino;
                }, 900);
            } else {
                mostrarMensagem('mensagem', traduzirErroAuth(resultado ? resultado.erro : ''), 'erro');
            }
        });
        formLogin.dataset.authBound = '1';
    }

    const formCadastro = document.getElementById('form-cadastro');
    if (formCadastro && !formCadastro.dataset.authBound) {
        formCadastro.addEventListener('submit', async function(e) {
            e.preventDefault();

            if (!supabaseClient) {
                mostrarMensagem('mensagem', 'Serviço de autenticação indisponível no momento. Tente recarregar a página.', 'info');
                return;
            }

            const nome = document.getElementById('cadastro-nome').value.trim();
            const email = document.getElementById('cadastro-email').value.trim();
            const senha = document.getElementById('cadastro-senha').value;
            const btnSubmit = formCadastro.querySelector('button[type="submit"]');
            const btnOriginalHTML = btnSubmit ? btnSubmit.innerHTML : '';

            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Criando conta...';
            }

            let resultado;
            try {
                resultado = await fazerCadastro(nome, email, senha);
            } finally {
                if (btnSubmit) {
                    btnSubmit.disabled = false;
                    btnSubmit.innerHTML = btnOriginalHTML;
                }
            }

            if (resultado && resultado.sucesso) {
                if (resultado.sessaoAtiva) {
                    mostrarMensagem('mensagem', 'Conta criada com sucesso! Redirecionando...', 'sucesso');
                    setTimeout(function() {
                        window.location.href = 'mapa.html';
                    }, 900);
                } else {
                    alternarAbaAuth('login');
                    mostrarMensagem('mensagem', 'Conta criada! Verifique seu e-mail para confirmar o cadastro e entrar.', 'sucesso');
                }
            } else {
                mostrarMensagem('mensagem', traduzirErroAuth(resultado ? resultado.erro : ''), 'erro');
            }
        });
        formCadastro.dataset.authBound = '1';
    }
}

// Fazer login
async function fazerLogin(email, senha) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de autenticação indisponível no momento. Tente recarregar a página.' };
    }
    try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email: email,
            password: senha
        });

        if (error) throw error;

        sessaoUsuario = data.session;
        const user = (data && data.session && data.session.user) || (data && data.user) || null;
        const ehAdmin = await verificarUsuarioEhAdmin(user);
        return { sucesso: true, ehAdmin: ehAdmin };
    } catch (erro) {
        console.error('Erro ao fazer login:', erro);
        return { sucesso: false, erro: erro.message };
    }
}

// Criar conta de usuário comum
async function fazerCadastro(nome, email, senha) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de autenticação indisponível no momento. Tente recarregar a página.' };
    }
    try {
        const emailRedirectTo = (window.location && window.location.origin && window.location.origin !== 'null')
            ? window.location.origin + window.location.pathname
            : undefined;

        const { data, error } = await supabaseClient.auth.signUp({
            email: email,
            password: senha,
            options: {
                emailRedirectTo: emailRedirectTo,
                data: {
                    nome: nome,
                    role: 'user'
                }
            }
        });

        if (error) throw error;

        sessaoUsuario = data ? data.session : null;
        return { sucesso: true, sessaoAtiva: Boolean(data && data.session) };
    } catch (erro) {
        console.error('Erro ao criar conta:', erro);
        return { sucesso: false, erro: erro.message };
    }
}

// Fazer logout
async function fazerLogout() {
    if (!supabaseClient) {
        window.location.href = 'index.html';
        return;
    }
    try {
        saindoManualmente = true;
        const { error } = await supabaseClient.auth.signOut();

        if (error) throw error;

        sessaoUsuario = null;
        window.location.href = 'index.html';
    } catch (erro) {
        saindoManualmente = false;
        console.error('Erro ao fazer logout:', erro);
        alert('Erro ao fazer logout. Tente novamente.');
    }
}

// Configurar botão de sair na página admin
const btnSair = document.getElementById('btn-sair');
if (btnSair) {
    btnSair.addEventListener('click', fazerLogout);
}

// Listener para mudanças na autenticação
if (supabaseClient && supabaseClient.auth && typeof supabaseClient.auth.onAuthStateChange === 'function') {
    supabaseClient.auth.onAuthStateChange(function(event, session) {
        sessaoUsuario = session;

        if (!saindoManualmente && event === 'SIGNED_OUT' && ehPaginaAdmin()) {
            window.location.href = 'login.html';
        }
    });
}
