// Estado da sessão autenticada
let sessaoUsuario = null;
let saindoManualmente = false;

function detectarUrlRecuperacao() {
    try {
        if (window && window.__hidratabelPasswordRecovery) return true;
        const hash = String((window.location && window.location.hash) || '');
        const search = String((window.location && window.location.search) || '');
        return /type=recovery/i.test(hash) || /type=recovery/i.test(search);
    } catch (erro) {
        return false;
    }
}

let modoRecuperacaoSenha = detectarUrlRecuperacao();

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
        if (modoRecuperacaoSenha) {
            mostrarModoAuth('nova-senha');
        }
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

function mostrarModoAuth(modo) {
    const ehCadastro = modo === 'cadastro';
    const ehRecuperar = modo === 'recuperar';
    const ehNovaSenha = modo === 'nova-senha';
    const tabs = document.querySelector('.auth-tabs');
    const formLogin = document.getElementById('form-login');
    const formCadastro = document.getElementById('form-cadastro');
    const formRecuperar = document.getElementById('form-recuperar-senha');
    const formNovaSenha = document.getElementById('form-nova-senha');
    const titulo = document.getElementById('auth-titulo');
    const subtitulo = document.getElementById('auth-subtitulo');

    if (tabs) {
        tabs.style.display = (ehRecuperar || ehNovaSenha) ? 'none' : 'grid';
    }

    document.querySelectorAll('[data-auth-tab]').forEach(function(btn) {
        const ativo = btn.getAttribute('data-auth-tab') === (ehCadastro ? 'cadastro' : 'login');
        btn.classList.toggle('active', ativo);
        btn.setAttribute('aria-selected', ativo ? 'true' : 'false');
    });

    if (formLogin) formLogin.style.display = (!ehCadastro && !ehRecuperar && !ehNovaSenha) ? 'block' : 'none';
    if (formCadastro) formCadastro.style.display = ehCadastro ? 'block' : 'none';
    if (formRecuperar) formRecuperar.style.display = ehRecuperar ? 'block' : 'none';
    if (formNovaSenha) formNovaSenha.style.display = ehNovaSenha ? 'block' : 'none';

    if (titulo) {
        if (ehNovaSenha) {
            titulo.textContent = 'Definir Nova Senha';
        } else if (ehRecuperar) {
            titulo.textContent = 'Recuperar Senha';
        } else if (ehCadastro) {
            titulo.textContent = 'Criar conta no HidrataBel';
        } else {
            titulo.textContent = 'Entrar no HidrataBel';
        }
    }

    if (subtitulo) {
        if (ehNovaSenha) {
            subtitulo.textContent = 'Escolha uma nova senha para acessar sua conta';
        } else if (ehRecuperar) {
            subtitulo.textContent = 'Informe seu e-mail para receber o link de redefinição';
        } else if (ehCadastro) {
            subtitulo.textContent = 'Cadastre-se para mapear e acompanhar pontos de água potável';
        } else {
            subtitulo.textContent = 'Acesse sua conta para cadastrar e acompanhar pontos de água potável';
        }
    }

    limparMensagemAuth();
}

function alternarAbaAuth(aba) {
    mostrarModoAuth(aba === 'cadastro' ? 'cadastro' : 'login');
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
        } else if (ehPaginaLogin()) {
            if (modoRecuperacaoSenha) {
                mostrarModoAuth('nova-senha');
            } else if (session && session.user) {
                const ehAdmin = await verificarUsuarioEhAdmin(session.user);
                await renderizarMinhaConta(session.user, ehAdmin);
            }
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

    window.__hidratabelAdminAutorizado = true;
    try {
        window.dispatchEvent(new CustomEvent('hidratabel:admin-autorizado'));
    } catch (erroEvento) {
        // Ignora caso CustomEvent não esteja disponível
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

    const btnToggleSenha = document.getElementById('btn-toggle-alterar-senha');
    const formAlterarSenha = document.getElementById('form-alterar-senha-conta');
    if (btnToggleSenha && formAlterarSenha && !btnToggleSenha.dataset.toggleBound) {
        btnToggleSenha.addEventListener('click', function() {
            const aberto = formAlterarSenha.style.display !== 'none';
            formAlterarSenha.style.display = aberto ? 'none' : 'flex';
            btnToggleSenha.textContent = aberto ? 'Alterar senha' : 'Fechar';
        });
        btnToggleSenha.dataset.toggleBound = '1';
    }

    if (formAlterarSenha && !formAlterarSenha.dataset.pwdBound) {
        formAlterarSenha.addEventListener('submit', async function(e) {
            e.preventDefault();
            const novaSenha = document.getElementById('conta-nova-senha').value;
            const confirmarSenha = document.getElementById('conta-confirmar-senha').value;
            const btnSubmit = formAlterarSenha.querySelector('button[type="submit"]');

            if (novaSenha.length < 6) {
                mostrarMensagem('mensagem-conta-senha', 'A nova senha deve ter pelo menos 6 caracteres.', 'erro');
                return;
            }
            if (novaSenha !== confirmarSenha) {
                mostrarMensagem('mensagem-conta-senha', 'As senhas não coincidem.', 'erro');
                return;
            }

            const textoOriginal = btnSubmit ? btnSubmit.textContent : 'Atualizar senha';
            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Salvando...';
            }

            const resultado = await atualizarSenhaUsuario(novaSenha);

            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = textoOriginal;
            }

            if (resultado.sucesso) {
                formAlterarSenha.reset();
                mostrarMensagem('mensagem-conta-senha', 'Senha atualizada com sucesso!', 'sucesso');
            } else {
                mostrarMensagem('mensagem-conta-senha', traduzirErroAuth(resultado.erro), 'erro');
            }
        });
        formAlterarSenha.dataset.pwdBound = '1';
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

    const btnEsqueciSenha = document.getElementById('btn-esqueci-senha');
    if (btnEsqueciSenha && !btnEsqueciSenha.dataset.bound) {
        btnEsqueciSenha.addEventListener('click', function() {
            const emailLogin = document.getElementById('email');
            const emailRecuperar = document.getElementById('recuperar-email');
            if (emailLogin && emailRecuperar && emailLogin.value.trim()) {
                emailRecuperar.value = emailLogin.value.trim();
            }
            mostrarModoAuth('recuperar');
        });
        btnEsqueciSenha.dataset.bound = '1';
    }

    const btnVoltarLogin = document.getElementById('btn-voltar-login');
    if (btnVoltarLogin && !btnVoltarLogin.dataset.bound) {
        btnVoltarLogin.addEventListener('click', function() {
            mostrarModoAuth('login');
        });
        btnVoltarLogin.dataset.bound = '1';
    }

    const formRecuperar = document.getElementById('form-recuperar-senha');
    if (formRecuperar && !formRecuperar.dataset.authBound) {
        formRecuperar.addEventListener('submit', async function(e) {
            e.preventDefault();

            if (!supabaseClient) {
                mostrarMensagem('mensagem', 'Serviço de autenticação indisponível no momento. Tente recarregar a página.', 'info');
                return;
            }

            const email = document.getElementById('recuperar-email').value.trim();
            const btnSubmit = formRecuperar.querySelector('button[type="submit"]');
            const textoOriginal = btnSubmit ? btnSubmit.textContent : 'Enviar link de recuperação';

            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Enviando...';
            }

            const resultado = await solicitarRecuperacaoSenha(email);

            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = textoOriginal;
            }

            if (resultado.sucesso) {
                mostrarMensagem('mensagem', 'Se o e-mail estiver cadastrado, enviamos um link de recuperação. Confira sua caixa de entrada e spam.', 'sucesso');
            } else {
                mostrarMensagem('mensagem', traduzirErroAuth(resultado.erro), 'erro');
            }
        });
        formRecuperar.dataset.authBound = '1';
    }

    const formNovaSenha = document.getElementById('form-nova-senha');
    if (formNovaSenha && !formNovaSenha.dataset.authBound) {
        formNovaSenha.addEventListener('submit', async function(e) {
            e.preventDefault();

            const novaSenha = document.getElementById('nova-senha').value;
            const confirmarSenha = document.getElementById('confirmar-nova-senha').value;
            const btnSubmit = formNovaSenha.querySelector('button[type="submit"]');

            if (novaSenha.length < 6) {
                mostrarMensagem('mensagem', 'A nova senha deve ter pelo menos 6 caracteres.', 'erro');
                return;
            }
            if (novaSenha !== confirmarSenha) {
                mostrarMensagem('mensagem', 'As senhas não coincidem.', 'erro');
                return;
            }

            const textoOriginal = btnSubmit ? btnSubmit.textContent : 'Salvar nova senha';
            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Salvando...';
            }

            const resultado = await atualizarSenhaUsuario(novaSenha);

            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = textoOriginal;
            }

            if (resultado.sucesso) {
                modoRecuperacaoSenha = false;
                if (window.history && typeof window.history.replaceState === 'function') {
                    window.history.replaceState({}, document.title, window.location.pathname);
                }
                mostrarMensagem('mensagem', 'Senha redefinida com sucesso! Redirecionando...', 'sucesso');
                setTimeout(function() {
                    window.location.href = 'mapa.html';
                }, 1000);
            } else {
                mostrarMensagem('mensagem', traduzirErroAuth(resultado.erro), 'erro');
            }
        });
        formNovaSenha.dataset.authBound = '1';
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

// Solicitar recuperação de senha por e-mail
async function solicitarRecuperacaoSenha(email) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de autenticação indisponível no momento. Tente recarregar a página.' };
    }
    try {
        const redirectTo = (window.location && window.location.origin && window.location.origin !== 'null')
            ? new URL('login.html', window.location.href).href
            : undefined;

        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
            redirectTo: redirectTo
        });
        if (error) throw error;
        return { sucesso: true };
    } catch (erro) {
        console.error('Erro ao solicitar recuperação de senha:', erro);
        return { sucesso: false, erro: erro.message };
    }
}

// Atualizar senha do usuário (recuperação ou Minha Conta)
async function atualizarSenhaUsuario(novaSenha) {
    if (!supabaseClient) {
        return { sucesso: false, erro: 'Serviço de autenticação indisponível no momento. Tente recarregar a página.' };
    }
    try {
        const { error } = await supabaseClient.auth.updateUser({
            password: novaSenha
        });
        if (error) throw error;
        return { sucesso: true };
    } catch (erro) {
        console.error('Erro ao atualizar senha:', erro);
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

        if (event === 'PASSWORD_RECOVERY') {
            modoRecuperacaoSenha = true;
            if (ehPaginaLogin()) {
                const guestView = document.getElementById('auth-guest-view');
                const accountView = document.getElementById('auth-account-view');
                if (accountView) accountView.style.display = 'none';
                if (guestView) guestView.style.display = 'block';
                mostrarModoAuth('nova-senha');
            }
            return;
        }

        if (!saindoManualmente && event === 'SIGNED_OUT' && ehPaginaAdmin()) {
            window.location.href = 'login.html';
        }
    });
}
