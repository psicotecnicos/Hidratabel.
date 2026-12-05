// Seletor de coordenadas no mapa de cadastro
const BELEM_LAT_CADASTRO = -1.4558;
const BELEM_LNG_CADASTRO = -48.4902;
let mapaCadastro = null;
let marcadorCadastro = null;

document.addEventListener('DOMContentLoaded', function() {
    inicializarMapaCadastro();
});

function garantirMapaCadastroInicializado() {
    if (mapaCadastro) return mapaCadastro;

    const mapaEl = document.getElementById('mapa-cadastro');
    if (!mapaEl || typeof L === 'undefined') return null;

    mapaCadastro = L.map('mapa-cadastro', {
        maxBounds: RMB_BOUNDS,
        maxBoundsViscosity: 1.0,
        minZoom: RMB_MIN_ZOOM,
        maxZoom: 21,
        preferCanvas: true,
        zoomSnap: 0.5,
        zoomDelta: 0.5,
        wheelPxPerZoomLevel: 120,
        wheelDebounceTime: 60,
        fadeAnimation: false
    }).setView([BELEM_LAT_CADASTRO, BELEM_LNG_CADASTRO], 13);

    conectarCamadaMapaPorTema(mapaCadastro);

    requestAnimationFrame(function() {
        if (mapaCadastro) mapaCadastro.invalidateSize({ animate: false });
    });

    let resizeCadastroFrame = null;
    window.addEventListener('resize', function() {
        if (resizeCadastroFrame) cancelAnimationFrame(resizeCadastroFrame);
        resizeCadastroFrame = requestAnimationFrame(function() {
            resizeCadastroFrame = null;
            if (mapaCadastro) mapaCadastro.invalidateSize({ animate: false });
        });
    }, { passive: true });

    mapaCadastro.on('click', function(e) {
        if (!estaNaRegiaoMetropolitana(e.latlng.lat, e.latlng.lng)) {
            mostrarMensagem('mensagem', 'Selecione um ponto dentro da Região Metropolitana de Belém e Ananindeua.', 'erro');
            return;
        }
        definirCoordenadasNoMapa(e.latlng.lat, e.latlng.lng, false);
        preencherEnderecoReverso(e.latlng.lat, e.latlng.lng);
    });

    return mapaCadastro;
}

function inicializarMapaCadastro() {
    const mapaEl = document.getElementById('mapa-cadastro');
    if (!mapaEl) return;

    if ('IntersectionObserver' in window) {
        const observador = new IntersectionObserver(function(entradas) {
            if (entradas.some(entrada => entrada.isIntersecting)) {
                garantirMapaCadastroInicializado();
                observador.disconnect();
            }
        }, { rootMargin: '200px' });
        observador.observe(mapaEl);
    } else {
        garantirMapaCadastroInicializado();
    }

    const inputLat = document.getElementById('latitude');
    const inputLng = document.getElementById('longitude');
    const sincronizarInputs = function() {
        const lat = Number(inputLat.value.trim().replace(',', '.'));
        const lng = Number(inputLng.value.trim().replace(',', '.'));
        if (
            inputLat.value.trim() && inputLng.value.trim() &&
            estaNaRegiaoMetropolitana(lat, lng)
        ) {
            garantirMapaCadastroInicializado();
            definirCoordenadasNoMapa(lat, lng, true);
        }
    };
    if (inputLat && inputLng) {
        inputLat.addEventListener('change', sincronizarInputs);
        inputLng.addEventListener('change', sincronizarInputs);
    }

    const btnLocalizacao = document.getElementById('btn-usar-localizacao-cadastro');
    if (btnLocalizacao) {
        btnLocalizacao.addEventListener('click', function() {
            if (!navigator.geolocation) {
                mostrarMensagem('mensagem', 'Geolocalização não é suportada pelo seu navegador.', 'erro');
                return;
            }
            const originalHTML = btnLocalizacao.innerHTML;
            btnLocalizacao.disabled = true;
            btnLocalizacao.textContent = 'Localizando...';

            navigator.geolocation.getCurrentPosition(
                function(posicao) {
                    const lat = posicao.coords.latitude;
                    const lng = posicao.coords.longitude;
                    if (!estaNaRegiaoMetropolitana(lat, lng)) {
                        mostrarMensagem('mensagem', 'Sua localização atual está fora da Região Metropolitana de Belém e Ananindeua. Clique no mapa para marcar o posto.', 'erro');
                        btnLocalizacao.disabled = false;
                        btnLocalizacao.innerHTML = originalHTML;
                        return;
                    }
                    garantirMapaCadastroInicializado();
                    definirCoordenadasNoMapa(lat, lng, true);
                    if (mapaCadastro) mapaCadastro.setView([lat, lng], 16);
                    preencherEnderecoReverso(lat, lng);
                    btnLocalizacao.disabled = false;
                    btnLocalizacao.innerHTML = originalHTML;
                },
                function(erro) {
                    console.error('Erro ao obter localização:', erro);
                    mostrarMensagem('mensagem', 'Não foi possível obter sua localização. Clique diretamente no mapa para marcar o ponto.', 'erro');
                    btnLocalizacao.disabled = false;
                    btnLocalizacao.innerHTML = originalHTML;
                }
            );
        });
    }
}

function definirCoordenadasNoMapa(lat, lng, centralizar) {
    const inputLat = document.getElementById('latitude');
    const inputLng = document.getElementById('longitude');
    if (inputLat) inputLat.value = lat.toFixed(6);
    if (inputLng) inputLng.value = lng.toFixed(6);

    if (!mapaCadastro) return;

    if (marcadorCadastro) {
        marcadorCadastro.setLatLng([lat, lng]);
    } else {
        marcadorCadastro = L.marker([lat, lng], { draggable: true }).addTo(mapaCadastro);
        marcadorCadastro.on('dragend', function() {
            const pos = marcadorCadastro.getLatLng();
            const clampedLat = Math.min(Math.max(pos.lat, RMB_BOUNDS[0][0]), RMB_BOUNDS[1][0]);
            const clampedLng = Math.min(Math.max(pos.lng, RMB_BOUNDS[0][1]), RMB_BOUNDS[1][1]);
            if (clampedLat !== pos.lat || clampedLng !== pos.lng) {
                marcadorCadastro.setLatLng([clampedLat, clampedLng]);
            }
            if (inputLat) inputLat.value = clampedLat.toFixed(6);
            if (inputLng) inputLng.value = clampedLng.toFixed(6);
        });
    }

    if (centralizar) {
        mapaCadastro.setView([lat, lng], Math.max(mapaCadastro.getZoom(), 15));
    }
}

async function preencherEnderecoReverso(lat, lng) {
    const inputEndereco = document.getElementById('endereco');
    const inputBairro = document.getElementById('bairro');
    if (!inputEndereco || !inputBairro) return;
    if (inputEndereco.value.trim() && inputBairro.value.trim()) return;

    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`
        );
        if (!response.ok) return;
        const dados = await response.json();
        const addr = dados.address || {};

        if (!inputEndereco.value.trim()) {
            const rua = addr.road || addr.pedestrian || addr.footway || addr.square || '';
            const numero = addr.house_number ? `, ${addr.house_number}` : '';
            if (rua) inputEndereco.value = `${rua}${numero}`;
        }
        if (!inputBairro.value.trim()) {
            const bairro = addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || '';
            if (bairro) inputBairro.value = bairro;
        }
    } catch (erro) {
        console.warn('Não foi possível preencher endereço automaticamente:', erro);
    }
}

// Configurar formulário de cadastro
const formCadastro = document.getElementById('form-cadastro');
if (formCadastro) {
    formCadastro.addEventListener('reset', function() {
        if (mapaCadastro && marcadorCadastro) {
            mapaCadastro.removeLayer(marcadorCadastro);
            marcadorCadastro = null;
            mapaCadastro.setView([BELEM_LAT_CADASTRO, BELEM_LNG_CADASTRO], 13);
        }
    });

    formCadastro.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Coletar dados do formulário
        const checkboxesAcessibilidade = document.querySelectorAll('input[name="acessibilidade"]:checked');
        const acessibilidade = Array.from(checkboxesAcessibilidade).map(cb => cb.value);
        
        const latStr = document.getElementById('latitude').value.trim().replace(',', '.');
        const lngStr = document.getElementById('longitude').value.trim().replace(',', '.');
        const lat = Number(latStr);
        const lng = Number(lngStr);

        // Validar coordenadas
        if (
            !latStr || !lngStr ||
            !Number.isFinite(lat) || !Number.isFinite(lng) ||
            lat < -90 || lat > 90 ||
            lng < -180 || lng > 180
        ) {
            mostrarMensagem('mensagem', 'Latitude e Longitude devem ser coordenadas válidas (ex: -1.4558 e -48.4902).', 'erro');
            return;
        }

        if (!estaNaRegiaoMetropolitana(lat, lng)) {
            mostrarMensagem('mensagem', 'As coordenadas devem estar dentro da Região Metropolitana de Belém e Ananindeua.', 'erro');
            return;
        }

        const posto = {
            nome: document.getElementById('nome').value.trim(),
            endereco: document.getElementById('endereco').value.trim(),
            bairro: document.getElementById('bairro').value.trim(),
            tipo: document.getElementById('tipo').value,
            lat: lat,
            lng: lng,
            observacao: document.getElementById('observacao').value.trim(),
            acessibilidade: acessibilidade,
            horario_abertura: document.getElementById('horario_abertura').value,
            horario_fechamento: document.getElementById('horario_fechamento').value
        };
        
        // Desabilitar botão durante o envio
        const btnSubmit = formCadastro.querySelector('button[type="submit"]');
        const btnOriginalHTML = btnSubmit ? btnSubmit.innerHTML : '';
        if (btnSubmit) {
            btnSubmit.disabled = true;
            btnSubmit.textContent = 'Enviando...';
        }
        
        let resultado;
        try {
            // Enviar para Supabase
            resultado = await inserirPosto(posto);
        } finally {
            // Reabilitar botão preservando o ícone original
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = btnOriginalHTML;
            }
        }
        
        if (resultado && resultado.sucesso) {
            mostrarMensagem('mensagem', 'Posto cadastrado com sucesso! Aguarde a aprovação do administrador.', 'sucesso');
            formCadastro.reset();
        } else {
            mostrarMensagem('mensagem', 'Erro ao cadastrar posto: ' + (resultado ? resultado.erro : 'erro inesperado'), 'erro');
        }
    });
}
