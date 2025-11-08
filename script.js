let checkFaceInterval = null;
let nomeInputTimer = null;
let emailInputTimer = null;
const DEBOUNCE_TIME = 500;

const loginFormSection = document.getElementById('loginFormSection');
const facialLoginFormSection = document.getElementById('facialLoginFormSection');
const registerFormSection = document.getElementById('registerFormSection');

const statusMessage = document.getElementById('statusMessage');
const loadingSpinner = document.getElementById('loadingSpinner');

const registerVideo = document.getElementById('registerVideo');
const registerCanvas = document.getElementById('registerCanvas');
const loginVideo = document.getElementById('loginVideo');
const loginCanvas = document.getElementById('loginCanvas');

const loginContainer = document.getElementById('login-container');
const dashboardContainer = document.getElementById('dashboard-container');

let stream;
const API_BASE_URL = 'http://localhost:5000';

let faceDetectionAttempts = 0;
let maxFaceDetectionAttempts = 5;
let autoAuthAttempts = 0;
let maxAutoAuthAttempts = 3;
let isProcessingAuth = false;

let faceDetector;
let feedbackLoopId = null;
let currentFeedbackElement = null;

if (typeof window !== 'undefined' && 'FaceDetector' in window) {
    try {
        faceDetector = new FaceDetector({ fastMode: true });
        console.log('FaceDetector API inicializado.');
    } catch (e) {
        console.error('Erro ao inicializar FaceDetector:', e);
        faceDetector = null;
    }
} else if (typeof window !== 'undefined') {
    console.warn('FaceDetector API não é suportada neste navegador. Feedback em tempo real desativado.');
}

async function createDynamicPropertyCards(nivel, container) {
    if (!container) {
        console.error('Container não fornecido para createDynamicPropertyCards');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/get-dashboard-data/${nivel}`);
        const result = await response.json();

        if (!result.success) {
            console.error('Erro ao buscar dados:', result.message);
            createEmptyPropertyState(container, nivel);
            return;
        }

        const data = result.data;
        container.innerHTML = '';
        let totalCards = 0;

        // Criar cards para relatórios
        if (data.relatorios && data.relatorios.length > 0) {
            data.relatorios.forEach(relatorio => {
                const card = buildDynamicPropertyCard(relatorio, nivel, 'relatorio');
                container.appendChild(card);
                totalCards++;
            });
        }

        if (totalCards === 0) {
            createEmptyPropertyState(container, nivel);
        } else {
            console.log(`${totalCards} property cards criados dinamicamente para nível ${nivel}`);
            applyStaggeredAnimation(container);
        }

    } catch (error) {
        console.error('Erro ao criar property cards dinâmicos:', error);
        createErrorPropertyState(container);
    }
}

function buildDynamicPropertyCard(item, nivel, tipo) {
    const card = document.createElement('div');
    card.className = 'property-card';
    card.setAttribute('data-nivel', nivel);
    card.setAttribute('data-tipo', tipo);
    card.setAttribute('data-id', item.id || 'unknown');

    let icon = item.icone || getDefaultIcon(tipo);
    const detailsHTML = buildPropertyDetails(item.detalhes || {}, tipo);
    const itemLevel = item.nivel_acesso || item.nivel || nivel;

    card.innerHTML = `
        <span class="property-level">Nível ${itemLevel}</span>
        <div class="property-header">
            <i class="${icon} property-icon-header"></i>
            <h4 class="property-title">${item.titulo}</h4>
        </div>
        <p class="property-subtitle">${item.valor}</p>
        <hr>
        ${detailsHTML}
    `;
    card.classList.add(`property-card-${tipo}`);
    return card;
}

function getDefaultIcon(tipo) {
    switch(tipo) {
        case 'relatorio': return 'fas fa-file-alt';
        case 'propriedade': return 'fas fa-building';
        case 'alerta': return 'fas fa-exclamation-circle';
        default: return 'fas fa-info-circle';
    }
}


function buildPropertyDetails(detalhes, tipo) {
    if (!detalhes || Object.keys(detalhes).length === 0) {
        return `
            <div class="property-detail">
                <i class="fas fa-info-circle"></i>
                <span>Dados sendo processados...</span>
            </div>
        `;
    }

    let detailsHTML = '';
    const detailMap = {
        'localizacao': { icon: 'fa-map-marker-alt', label: '' },
        'tamanho': { icon: '', label: '' },
        'impacto_hidrico': { icon: 'fa-tint', label: 'Impacto Hídrico', isStatus: true },
        'ultima_inspecao': { icon: 'fa-calendar-alt', label: 'Última inspeção' },
        'ultima_atualizacao': { icon: 'fa-calendar-alt', label: 'Última atualização' },
        'responsavel': { icon: 'fa-user-tie', label: 'Responsável' },
        'regiao': { icon: 'fa-globe-americas', label: 'Região' },
        'rotas': { icon: 'fa-road', label: 'Rotas' },
        'lucro_bruto': { icon: 'fa-dollar-sign', label: 'Lucro Bruto' },
        'roi': { icon: 'fa-search-dollar', label: 'ROI' },
        'regioes_alvo': { icon: 'fa-map-marked-alt', label: 'Regiões-Alvo' },
        'forca_tarefa': { icon: 'fa-users', label: 'Força-Tarefa' }
    };

    if (detalhes.localizacao && detalhes.tamanho) {
         detailsHTML += `
            <div class="property-detail">
                <i class="fas ${detailMap.localizacao.icon}"></i>
                <span>${detalhes.localizacao} • ${detalhes.tamanho}</span>
            </div>
        `;
    } else if (detalhes.localizacao) {
         detailsHTML += `
            <div class="property-detail">
                <i class="fas ${detailMap.localizacao.icon}"></i>
                <span>${detalhes.localizacao}</span>
            </div>
        `;
    }

    for (const key in detalhes) {
        if (key !== 'localizacao' && key !== 'tamanho' && detailMap[key]) {
            const config = detailMap[key];
            const value = detalhes[key];
            if (config.isStatus) {
                const statusClass = value.toLowerCase().replace(/\s+/g, '-'); // Ex: "Alto Risco" -> "alto-risco"
                detailsHTML += `
                    <div class="property-detail">
                        ${config.icon ? `<i class="fas ${config.icon}"></i>` : ''}
                        ${config.label ? `<span>${config.label}:</span>` : ''}
                        <span class="status-tag ${statusClass}">${value}</span>
                    </div>
                `;
            } else {
                 detailsHTML += `
                    <div class="property-detail">
                         ${config.icon ? `<i class="fas ${config.icon}"></i>` : ''}
                        <span>${config.label ? `${config.label}: ` : ''}${value}</span>
                    </div>
                `;
            }
        } else if (!detailMap[key] && key !== 'localizacao' && key !== 'tamanho') {
             detailsHTML += `
                <div class="property-detail">
                    <i class="fas fa-info-circle"></i>
                    <span>${key.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())}: ${detalhes[key]}</span>
                </div>
            `;
        }
    }


    return detailsHTML || `
        <div class="property-detail">
            <i class="fas fa-info-circle"></i>
            <span>Informações não disponíveis</span>
        </div>
    `;
}

function createEmptyPropertyState(container, nivel) {
    const tipoSecao = nivel === 1 ? 'propriedades' :
        nivel === 2 ? 'relatórios estratégicos' :
            'relatórios confidenciais';

    container.innerHTML = `
        <div class="empty-property-state" style="
            text-align: center; 
            padding: 40px; 
            color: #666; 
            background: #f9f9f9; 
            border-radius: 12px; 
            border: 2px dashed #ddd;
            width: 100%; /* Garante que ocupe o espaço */
        ">
            <i class="fas fa-folder-open" style="font-size: 3rem; margin-bottom: 20px; color: #ccc;"></i>
            <h3 style="margin-bottom: 10px;">Nenhuma informação encontrada</h3>
            <p>Não há ${tipoSecao} cadastradas para o nível ${nivel}</p>
            <small style="color: #999;">Os dados serão exibidos quando disponíveis no sistema</small>
        </div>
    `;
}


function createErrorPropertyState(container) {
    container.innerHTML = `
        <div class="error-property-state" style="
            text-align: center; 
            padding: 40px; 
            color: #f44336;
            background: #ffebee;
            border-radius: 12px;
            border: 2px solid #ffcdd2;
            width: 100%; /* Garante que ocupe o espaço */
        ">
            <i class="fas fa-exclamation-triangle" style="font-size: 3rem; margin-bottom: 20px;"></i>
            <h3 style="margin-bottom: 10px;">Erro ao carregar dados</h3>
            <p>Não foi possível carregar as informações do banco de dados</p>
            <button onclick="window.location.reload()" style="
                margin-top: 15px;
                padding: 8px 16px;
                background: #f44336;
                color: white;
                border: none;
                border-radius: 4px;
                cursor: pointer;
            ">Tentar novamente</button>
        </div>
    `;
}

function applyStaggeredAnimation(container) {
    const cards = container.querySelectorAll('.property-card');
    cards.forEach((card, index) => {
        card.style.opacity = '0';
        card.style.transform = 'translateY(20px)';
        card.style.transition = `opacity 0.5s ease ${index * 0.1}s, transform 0.5s ease ${index * 0.1}s`;

        void card.offsetWidth;

        card.style.opacity = '1';
        card.style.transform = 'translateY(0)';
    });
}

function getRegisterContext() {
    if (registerCanvas) {
        return registerCanvas.getContext('2d');
    }
    return null;
}

function getLoginContext() {
    if (loginCanvas) {
        return loginCanvas.getContext('2d');
    }
    return null;
}

function clearForm() {
    const forms = document.querySelectorAll('form');
    forms.forEach(form => form.reset());
}

function updateStatus(message, type = 'info') {
    if (statusMessage) {
        statusMessage.textContent = message;
        statusMessage.classList.remove('info', 'success', 'warning', 'error');
        statusMessage.classList.add(type);
        statusMessage.classList.add('show');

        clearTimeout(statusMessage.timeoutId);
        statusMessage.timeoutId = setTimeout(() => {
            statusMessage.classList.remove('show');
        }, 5000);
    }
}

function showCameraPermissionModal(callback) {
    const modal = document.getElementById('cameraPermissionModal');
    if (!modal) {
        updateStatus('Erro: Modal de permissão não encontrado.', 'error');
        return;
    }

    window.cameraPermissionCallback = callback;
    modal.classList.add('show');
}

function grantCameraPermission() {
    const modal = document.getElementById('cameraPermissionModal');
    if (modal) {
        modal.classList.remove('show');
    }

    if (window.cameraPermissionCallback) {
        window.cameraPermissionCallback();
        window.cameraPermissionCallback = null;
    }
}


function showLoading(show) {
    if (loadingSpinner) {
        loadingSpinner.classList.toggle('show', show);
    }
}

/**
 * 
 * @param {HTMLVideoElement} videoElement
 * @param {string} feedbackElementId 
 */
async function startCamera(videoElement, feedbackElementId) {

    if (!videoElement) {
        console.error("Elemento de vídeo não encontrado para iniciar a câmera.");
        updateStatus("Erro interno: Elemento de vídeo não encontrado.", "error");
        return;
    }
    showCameraPermissionModal(async () => {
        try {
            stopCamera();

            const constraints = {
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user',
                    frameRate: { ideal: 15 }
                }
            };

            stream = await navigator.mediaDevices.getUserMedia(constraints);
            videoElement.srcObject = stream;

            await new Promise((resolve) => {
                videoElement.onloadedmetadata = () => {
                    videoElement.play().then(resolve).catch(e => {
                         console.error("Erro ao iniciar play do vídeo:", e);
                         updateStatus("Erro ao iniciar a câmera.", "error");
                         resolve();
                    });
                };
            });

            updateStatus('Câmera ativada.', 'info');
            
            const feedbackElement = document.getElementById(feedbackElementId);
            if (feedbackElement) {
                 startRealtimeFeedback(videoElement, feedbackElement);
            } else {
                 console.warn(`Elemento de feedback com ID "${feedbackElementId}" não encontrado.`);
            }

        } catch (err) {
            let userMessage = 'Erro ao acessar a câmera. Verifique as permissões do navegador.';
            if (err.name === 'NotAllowedError') {
                userMessage = 'Permissão da câmera negada. Habilite o acesso nas configurações do navegador.';
            } else if (err.name === 'NotFoundError') {
                 userMessage = 'Nenhuma câmera encontrada. Verifique se está conectada.';
            }
            updateStatus(userMessage, 'error');
            console.error("Erro ao iniciar a câmera: ", err.name, err.message);
        }
    });
}


function stopCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
        console.log("Câmera parada.");
    }

    if (feedbackLoopId) {
        cancelAnimationFrame(feedbackLoopId);
        feedbackLoopId = null;
        console.log("Loop de feedback parado.");
    }
    if (currentFeedbackElement) {
        currentFeedbackElement.textContent = '';
        currentFeedbackElement.className = 'camera-feedback';
        currentFeedbackElement = null;
    }
    // --- FIM DA MODIFICAÇÃO ---

    faceDetectionAttempts = 0;
    autoAuthAttempts = 0;
    isProcessingAuth = false; 
}


function captureImageOptimized(videoElement, canvasElement, context) {
    if (!videoElement || !canvasElement || !context || videoElement.readyState < videoElement.HAVE_CURRENT_DATA) {
        console.warn("Não foi possível capturar imagem: vídeo não pronto ou elementos ausentes.");
        return null;
    }

    const videoWidth = videoElement.videoWidth;
    const videoHeight = videoElement.videoHeight;

    const targetWidth = 320;
    const targetHeight = (videoHeight / videoWidth) * targetWidth;

    canvasElement.width = targetWidth;
    canvasElement.height = targetHeight;
    context.drawImage(videoElement, 0, 0, targetWidth, targetHeight);

    return canvasElement.toDataURL('image/jpeg', 0.8);
}

function captureImage(videoElement, canvasElement, context) {
    return captureImageOptimized(videoElement, canvasElement, context);
}

function captureMultipleImages(videoElement, canvasElement, context, count = 5, interval = 300) {
    return new Promise((resolve, reject) => {
        const images = [];
        let capturedCount = 0;

        if (!videoElement || !canvasElement || !context) {
            console.error("Elementos inválidos para captura múltipla.");
            return reject(new Error("Elementos de vídeo/canvas inválidos."));
        }

        const captureInterval = setInterval(() => {
            if (!stream) {
                clearInterval(captureInterval);
                console.warn("Captura múltipla interrompida: câmera parada.");
                return reject(new Error("Câmera foi desligada durante a captura."));
            }

            const imageData = captureImage(videoElement, canvasElement, context);
            if (imageData) {
                images.push(imageData);
                capturedCount++;
                updateStatus(`Capturando imagem ${capturedCount} de ${count}...`, 'info');
            } else {
                 console.warn(`Falha ao capturar imagem ${capturedCount + 1}`);
            }

            if (capturedCount >= count) {
                clearInterval(captureInterval);
                if (images.length === count) {
                    resolve(images);
                } else {
                    console.warn(`Captura múltipla finalizada, mas apenas ${images.length}/${count} imagens foram capturadas com sucesso.`);
                    resolve(images);
                }
            }
        }, interval);

         setTimeout(() => {
            if (capturedCount < count) {
                clearInterval(captureInterval);
                console.error("Timeout na captura múltipla de imagens.");
                 reject(new Error("Tempo limite excedido ao capturar imagens."));
            }
         }, interval * count + 2000); // Dá 2 segundos extras de margem
    });
}



/**
 * Inicia o loop de análise em tempo real para dar feedback ao usuário.
 * @param {HTMLVideoElement} videoElement
 * @param {HTMLElement} feedbackElement
 */
function startRealtimeFeedback(videoElement, feedbackElement) {
    if (feedbackLoopId) {
        cancelAnimationFrame(feedbackLoopId);
        feedbackLoopId = null;
        console.log("Loop de feedback anterior parado.");
    }

    currentFeedbackElement = feedbackElement;

    // Tenta inicializar o FaceDetector
    if (typeof window !== 'undefined' && 'FaceDetector' in window && !faceDetector) {
         try {
             faceDetector = new FaceDetector({ fastMode: true });
             console.log('FaceDetector API inicializado para feedback.');
         } catch (e) {
             console.error('Erro ao (re)inicializar FaceDetector:', e);
             faceDetector = null;
         }
    }

    if (!faceDetector) {
        console.warn("FaceDetector não disponível. Feedback de posição/oval desativado.");
        if(currentFeedbackElement) {
            currentFeedbackElement.textContent = 'Feedback indisponível';
            currentFeedbackElement.className = 'camera-feedback warning';
        }
        return;
    }

    const videoContainer = videoElement.closest('.camera-container');
    const ovalGuide = videoContainer ? videoContainer.querySelector('.face-guide') : null;

    if (!ovalGuide) {
        console.warn(".face-guide NÃO encontrado! A verificação 'Posição Ideal' não funcionará corretamente.");
        console.error("Continuando sem guia oval, Posição Ideal usará centro do vídeo.");
    }

    console.log("Iniciando loop de feedback (Restrito ao Oval)...");

    // Constantes de tamanho (ajuste se necessário - usando pixels na tela agora)
    const MIN_FACE_WIDTH_ON_SCREEN = 80; // Largura mínima do rosto detectado NA TELA
    const MAX_FACE_WIDTH_ON_SCREEN = 200; // Largura máxima do rosto detectado NA TELA

    const analyzeFrame = async () => {
        if (!stream || !currentFeedbackElement || !videoElement || videoElement.readyState < videoElement.HAVE_CURRENT_DATA) {
            if (feedbackLoopId) cancelAnimationFrame(feedbackLoopId);
            feedbackLoopId = null;
            if (ovalGuide) ovalGuide.classList.remove('face-detected-highlight');
            return;
        }

        if (!faceDetector) {
            console.warn("analyzeFrame: faceDetector é nulo. Parando loop.");
            if (feedbackLoopId) cancelAnimationFrame(feedbackLoopId);
            feedbackLoopId = null;

            if (currentFeedbackElement) {
                currentFeedbackElement.textContent = 'Feedback indisponível';
                currentFeedbackElement.className = 'camera-feedback warning';
            }
            return;
        }

        const videoRect = videoElement.getBoundingClientRect();
        const ovalRect = ovalGuide ? ovalGuide.getBoundingClientRect() : null;

        let faceDetectedInFrame = false;
        let feedbackMsg = 'Posicione o rosto no guia';
        let feedbackClass = 'camera-feedback warning';

        try {
            const faces = await faceDetector.detect(videoElement);

            if (faces.length > 0) {
                faceDetectedInFrame = true;
                const box = faces[0].boundingBox;

                const scaleX = videoRect.width / videoElement.videoWidth;
                const scaleY = videoRect.height / videoElement.videoHeight;
                const faceScreenX = videoRect.left + (box.x * scaleX);
                const faceScreenY = videoRect.top + (box.y * scaleY);
                const faceScreenWidth = box.width * scaleX;
                const faceScreenCenterX = faceScreenX + faceScreenWidth / 2;
                const faceScreenCenterY = faceScreenY + faceScreenHeight / 2;

                // --- LÓGICA REFINADA ---
                // 1. Verifica se o oval existe para fazer a checagem
                if (ovalRect) {
                    // 2. Verifica se o CENTRO do rosto está DENTRO do oval
                    const isHorizontallyInside = faceScreenCenterX > ovalRect.left && faceScreenCenterX < ovalRect.right;
                    const isVerticallyInside = faceScreenCenterY > ovalRect.top && faceScreenCenterY < ovalRect.bottom;
                    const isWithinOval = isHorizontallyInside && isVerticallyInside;

                    // 3. Verifica o TAMANHO do rosto (largura na tela)
                    const isSizeOk = faceScreenWidth >= MIN_FACE_WIDTH_ON_SCREEN && faceScreenWidth <= MAX_FACE_WIDTH_ON_SCREEN;

                    // 4. Define o Feedback baseado nas condições
                    if (isWithinOval) {
                        if (isSizeOk) {
                            feedbackMsg = '✓ Posição Ideal';
                            feedbackClass = 'camera-feedback good';
                        } else if (faceScreenWidth < MIN_FACE_WIDTH_ON_SCREEN) {
                            feedbackMsg = 'Aproxime-se';
                            feedbackClass = 'camera-feedback warning';
                        } else {
                            feedbackMsg = 'Afaste-se';
                            feedbackClass = 'camera-feedback warning';
                        }
                    } else {
                        feedbackMsg = 'Centralize o rosto no guia';
                        feedbackClass = 'camera-feedback warning';
                    }
                } else {
                     const videoCenterX = videoElement.videoWidth / 2;
                     const videoCenterY = videoElement.videoHeight / 2;
                     const faceCenterX_video = box.x + box.width / 2;
                     const faceCenterY_video = box.y + box.height / 2;
                     const diffX = Math.abs(faceCenterX_video - videoCenterX) / videoElement.videoWidth;
                     const diffY = Math.abs(faceCenterY_video - videoCenterY) / videoElement.videoHeight;
                     const faceArea = (box.width * box.height) / (videoElement.videoWidth * videoElement.videoHeight); // Área relativa p/ fallback

                     if (faceArea < 0.08) feedbackMsg = 'Aproxime-se';
                     else if (faceArea > 0.30) feedbackMsg = 'Afaste-se';
                     else if (diffX > 0.15 || diffY > 0.15) feedbackMsg = 'Centralize o rosto';
                     else { feedbackMsg = '✓ Posição Ideal (Fallback)'; feedbackClass = 'camera-feedback good';}
                }

            }

        } catch (err) {
            console.warn("Erro durante a detecção no analyzeFrame:", err);
            
            if (err.name === 'NotSupportedError') {
                feedbackMsg = 'Detecção facial indisponível';
                feedbackClass = 'camera-feedback error';
                
                faceDetector = null; 
                if (feedbackLoopId) {
                    cancelAnimationFrame(feedbackLoopId);
                    feedbackLoopId = null;
                }
                console.warn("FaceDetector desativado permanentemente devido a 'NotSupportedError'.");
                if(currentFeedbackElement) {
                    currentFeedbackElement.textContent = feedbackMsg;
                    currentFeedbackElement.className = feedbackClass;
                }
            } else {
                feedbackMsg = 'Erro na análise';
                feedbackClass = 'camera-feedback error';
            }
            
            faceDetectedInFrame = false; 
        }

        currentFeedbackElement.textContent = feedbackMsg;
        currentFeedbackElement.className = feedbackClass;

        if (ovalGuide) {
            if (faceDetectedInFrame) {
                 ovalGuide.classList.add('face-detected-highlight');
            } else {
                 ovalGuide.classList.remove('face-detected-highlight');
            }
        }

        // Continua o loop
        if (stream) {
            feedbackLoopId = requestAnimationFrame(analyzeFrame);
        } else {
            feedbackLoopId = null;
             if (ovalGuide) ovalGuide.classList.remove('face-detected-highlight');
        }
    };

    analyzeFrame();
}

async function startAutoFacialAuth() {
    if (isProcessingAuth) {
        console.log("startAutoFacialAuth: Já está processando autenticação.");
        return;
    }

    const context = getLoginContext();
    if (!context || !loginVideo) {
        updateStatus('Erro ao inicializar câmera para autenticação.', 'error');
        return;
    }

    if (statusMessage && statusMessage.classList.contains('show')) {
        console.log("startAutoFacialAuth: Aguardando mensagem de status desaparecer.");
        await new Promise(resolve => {
            const checkInterval = setInterval(() => {
                if (!statusMessage || !statusMessage.classList.contains('show')) {
                    clearInterval(checkInterval);
                    resolve();
                }
            }, 100);
            setTimeout(() => { clearInterval(checkInterval); resolve(); }, 5100);
        });
        console.log("startAutoFacialAuth: Mensagem desapareceu, continuando.");
    }


    updateStatus('Procurando por rosto...', 'info');

    if (checkFaceInterval) {
        clearInterval(checkFaceInterval);
         console.log("startAutoFacialAuth: Limpando intervalo de verificação anterior.");
    }
     faceDetectionAttempts = 0;

    checkFaceInterval = setInterval(async () => {
        if (isProcessingAuth || faceDetectionAttempts >= maxFaceDetectionAttempts || !stream) {
             if (faceDetectionAttempts >= maxFaceDetectionAttempts) {
                  console.log("startAutoFacialAuth: Máximo de tentativas de detecção atingido.");
                  updateStatus('Não foi possível detectar um rosto. Tente manualmente.', 'warning');
             }
             if(!stream) console.log("startAutoFacialAuth: Câmera parada, interrompendo verificação.");
            clearInterval(checkFaceInterval);
            checkFaceInterval = null;
            return;
        }

        faceDetectionAttempts++;
        console.log(`startAutoFacialAuth: Tentativa ${faceDetectionAttempts}/${maxFaceDetectionAttempts}`);

        const imageData = captureImageOptimized(loginVideo, loginCanvas, context);
        if (imageData) {
            const feedbackText = currentFeedbackElement ? currentFeedbackElement.textContent : '';

            if (feedbackText.includes('Posição Ideal') || !faceDetector) {
                console.log("startAutoFacialAuth: Posição ideal detectada ou feedback indisponível. Tentando autenticar.");
                clearInterval(checkFaceInterval);
                checkFaceInterval = null;
                await authenticateUserOptimized();
            } else {
                 updateStatus(`Ajuste a posição... (${feedbackText})`, 'info');
            }
        } else {
            console.warn("startAutoFacialAuth: Falha ao capturar imagem na tentativa", faceDetectionAttempts);
             updateStatus('Erro ao capturar imagem...', 'warning');
        }

    }, 1200);
}

async function authenticateUserOptimized() {
    if (isProcessingAuth) {
        console.log("authenticateUserOptimized: Autenticação já em progresso.");
        return;
    }
    isProcessingAuth = true;

    if (feedbackLoopId) {
        cancelAnimationFrame(feedbackLoopId);
        feedbackLoopId = null;
    }
    if (currentFeedbackElement) {
        currentFeedbackElement.textContent = 'Processando...';
        currentFeedbackElement.className = 'camera-feedback info';
    }


    const context = getLoginContext();
    if (!context || !loginVideo) {
        updateStatus('Erro ao obter contexto da câmera.', 'error');
        isProcessingAuth = false;
        if (currentFeedbackElement && loginVideo) startRealtimeFeedback(loginVideo, currentFeedbackElement);
        return;
    }

    showLoading(true);
    updateStatus('Verificando identidade...', 'info');

    const imageData = captureImageOptimized(loginVideo, loginCanvas, context);
    if (!imageData) {
        updateStatus('Não foi possível capturar a imagem para autenticação.', 'error');
        showLoading(false);
        isProcessingAuth = false;
        if (currentFeedbackElement && loginVideo) startRealtimeFeedback(loginVideo, currentFeedbackElement);
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/authenticate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageData })
        });
        const result = await response.json();
        console.log("Resultado da autenticação:", result);

        showLoading(false);
        if (result.success) {
            updateStatus(result.message, 'success');
            document.body.classList.add('authenticated');
            showDashboard(result.user.nivel_acesso, result.user);
            autoAuthAttempts = 0;
            faceDetectionAttempts = 0;
        } else {
            autoAuthAttempts++;
            updateStatus(`${result.message} (Tentativa ${autoAuthAttempts}/${maxAutoAuthAttempts})`, 'warning');

            if (autoAuthAttempts >= maxAutoAuthAttempts) {
                console.warn("Máximo de tentativas de autenticação falhou.");
                 updateStatus('Falha na autenticação após múltiplas tentativas. Tente novamente ou use outro método.', 'error');
                autoAuthAttempts = 0;
                isProcessingAuth = false;
                 if (currentFeedbackElement && loginVideo && stream) {
                     startRealtimeFeedback(loginVideo, currentFeedbackElement);
                 } else {
                     toggleForm('login');
                 }

            } else {
                console.log(`Agendando nova tentativa de autenticação em 1.5s.`);
                setTimeout(() => {
                    isProcessingAuth = false;
                    if (stream && facialLoginFormSection && facialLoginFormSection.classList.contains('active')) {
                         startAutoFacialAuth();
                    }
                }, 1500);
            }
        }
    } catch (error) {
        showLoading(false);
        isProcessingAuth = false;
        updateStatus(`Erro de conexão ao autenticar: ${error.message}`, 'error');
        console.error("Erro na chamada /authenticate: ", error);
         if (currentFeedbackElement && loginVideo && stream) {
             startRealtimeFeedback(loginVideo, currentFeedbackElement);
         }
    }
}


// Função para autenticação manual
async function authenticateUser() {
    console.log("Chamando autenticação manual...");
    if (checkFaceInterval) {
        clearInterval(checkFaceInterval);
        checkFaceInterval = null;
    }
    faceDetectionAttempts = 0;
    autoAuthAttempts = 0;
    await authenticateUserOptimized();
}


function toggleForm(formType) {
    console.log("Trocando para formulário:", formType);
    stopCamera();

    const sections = document.querySelectorAll('.form-section');
    sections.forEach(section => section.classList.remove('active'));

    clearForm();

    if (formType === 'login') {
        if (loginFormSection) loginFormSection.classList.add('active');
    } else if (formType === 'register') {
        if (registerFormSection) {
            registerFormSection.classList.add('active');
            if (registerVideo) {
                setTimeout(() => startCamera(registerVideo, 'registerFeedback'), 100);
            } else {
                 console.error("Elemento registerVideo não encontrado.");
            }
        }
    } else if (formType === 'facialLogin') {
         showFacialLogin();
    }
}

function showFacialLogin() {
     console.log("Mostrando login facial...");
     stopCamera();

    if (loginFormSection) loginFormSection.classList.remove('active');
    if (registerFormSection) registerFormSection.classList.remove('active');

    if (facialLoginFormSection) {
        facialLoginFormSection.classList.add('active');
        if (loginVideo) {
            setTimeout(() => {
                 startCamera(loginVideo, 'loginFeedback').then(() => {
                    setTimeout(() => {
                        startAutoFacialAuth();
                    }, 1500); 
                }).catch(err => {
                    console.error("Erro ao iniciar câmera para login facial:", err);

                });
            }, 100);
        } else {
            console.error("Elemento loginVideo não encontrado.");
        }
    }
}


async function showDashboard(nivel, user) {
     console.log(`Mostrando dashboard para nível ${nivel}, usuário:`, user);
    stopCamera(); 

    if (loginContainer) loginContainer.classList.remove('visible');
    if (dashboardContainer) dashboardContainer.classList.add('visible');

    document.querySelectorAll('.dashboard-level-screen').forEach(screen => {
        screen.classList.remove('active');
    });

    const targetDashboard = document.getElementById(`dashboard-level-${nivel}`);
    if (!targetDashboard) {
         console.error(`Elemento do dashboard para nível ${nivel} não encontrado!`);
         updateStatus(`Erro ao carregar interface do nível ${nivel}.`, 'error');
         logout();
         return;
    }

    targetDashboard.classList.add('active');

    const userNameElement = targetDashboard.querySelector(`#userNameDashboard${nivel === 1 ? '' : nivel}`);
    const userLevelElement = targetDashboard.querySelector(`#userLevelDashboard${nivel === 1 ? '' : nivel}`);
    if (user && userNameElement) {
        userNameElement.textContent = user.nome || 'Usuário';
    }
    if (user && userLevelElement) {
         userLevelElement.textContent = nivel;
    }

    showLoading(true);
    updateStatus('Carregando dados...', 'info');

    try {
        const response = await fetch(`${API_BASE_URL}/get-dashboard-data/${nivel}`);
        const result = await response.json();

        console.log('Dados recebidos da API para dashboard:', result);
        if (result.success && result.data) {
            populateDashboard(targetDashboard, result.data, nivel);

            const propertyGrid = targetDashboard.querySelector('.property-grid');
            if (propertyGrid) {
                await createDynamicPropertyCards(nivel, propertyGrid);
            } else {
                 console.warn("Elemento .property-grid não encontrado no dashboard nível", nivel);
            }

            updateStatus('Dashboard carregado!', 'success');
        } else {
            updateStatus(`Erro ao carregar dados: ${result.message || 'Resposta inválida'}`, 'error');
             // Mostrar estado de erro no lugar dos cards/propriedades?
             const propertyGrid = targetDashboard.querySelector('.property-grid');
             if(propertyGrid) createErrorPropertyState(propertyGrid);
             const cardGrid = targetDashboard.querySelector('.dashboard-card-grid');
             if(cardGrid) cardGrid.innerHTML = '<p style="color: red; text-align: center;">Erro ao carregar cards.</p>';
        }
    } catch (error) {
        console.error('Erro na requisição /get-dashboard-data:', error);
        updateStatus(`Erro de conexão: ${error.message}`, 'error');
         const propertyGrid = targetDashboard.querySelector('.property-grid');
         if(propertyGrid) createErrorPropertyState(propertyGrid);
         const cardGrid = targetDashboard.querySelector('.dashboard-card-grid');
         if(cardGrid) cardGrid.innerHTML = '<p style="color: red; text-align: center;">Erro de conexão ao carregar cards.</p>';
    } finally {
        showLoading(false);
    }
}


function populateDashboard(dashboardElement, data, nivel) {
     console.log("Populando dashboard nível", nivel, "com dados:", data);
    const cardGrid = dashboardElement.querySelector('.dashboard-card-grid');
    const alertSection = dashboardElement.querySelector('.dashboard-alert');

    if (cardGrid) cardGrid.innerHTML = '';
    if (alertSection) alertSection.innerHTML = '';

    if ((nivel === 3 || nivel === 2) && Array.isArray(data.cards)) {
        const grouped = {};
        data.cards.forEach(card => {
            const origem = card.nivel_acesso || card.nivel || nivel;
            if (!grouped[origem]) grouped[origem] = [];
            grouped[origem].push(card);
        });

        const container = cardGrid;

        // Remove intro anterior se houver
        const existingIntro = dashboardElement.querySelector('.dashboard-intro-banner');
        if (existingIntro) existingIntro.remove();

        if (container) {
            container.innerHTML = '';

            // Renderiza seções organizadas por nível
            Object.keys(grouped).sort((a,b) => a - b).forEach(nivelOrigem => {
                const section = document.createElement('div');
                section.classList.add('nivel-section', `nivel-${nivelOrigem}`);

                const sectionTitle = document.createElement('h3');
                sectionTitle.classList.add('nivel-section-title');
                sectionTitle.textContent = `Dados Nível ${nivelOrigem}`;
                section.appendChild(sectionTitle);

                const sectionGrid = document.createElement('div');
                sectionGrid.className = 'dashboard-card-grid-inner';

                grouped[nivelOrigem].forEach(card => {
                    const cardElement = document.createElement('div');
                    cardElement.className = `dashboard-card ${card.cor || 'default-card'}`;
                    cardElement.innerHTML = `
                        <i class="${card.icone || 'fas fa-info-circle'} card-icon"></i>
                        <div class="card-info">
                            <p class="card-title">${card.titulo || 'Sem Título'}</p>
                            <h3 class="card-value">${card.valor === 0 ? '0' : (card.valor || '-')}</h3>
                        </div>
                    `;
                    sectionGrid.appendChild(cardElement);
                });

                section.appendChild(sectionGrid);
                container.appendChild(section);
            });
        }
        // Alertas para nível 2 (se houver) - Fora do loop de cards
        if (nivel === 2 && alertSection && data.alertas && data.alertas.length > 0) {
            // Mostra apenas alertas do nível 2 ou 1
            const relevantAlerts = data.alertas.filter(a => a.nivel_acesso <= 2);
            if (relevantAlerts.length > 0) {
                 const alert = relevantAlerts[0];
                 const alertClass = alert.cor ? `${alert.cor}-alert` : 'info-alert';
                 alertSection.className = `dashboard-alert ${alertClass}`;
                 alertSection.innerHTML = `
                    <i class="${alert.icone || 'fas fa-bell'} alert-icon"></i>
                    <div>
                        <h4>${alert.titulo || 'Alerta'}</h4>
                        <p>${alert.valor || 'Informação importante.'}</p>
                    </div>
                `;
                 alertSection.style.display = 'flex';
            } else {
                 alertSection.style.display = 'none';
            }
        } else if (alertSection) {
            alertSection.style.display = 'none';
        }


    }
    // --- Comportamento padrão para Nível 1 ---
    else if (nivel === 1) {
        if (cardGrid && data.cards && data.cards.length > 0) {
             data.cards.forEach(card => {
                 const cardElement = document.createElement('div');
                 cardElement.className = `dashboard-card ${card.cor || 'default-card'}`;
                 cardElement.innerHTML = `
                    <i class="${card.icone || 'fas fa-info-circle'} card-icon"></i>
                    <div class="card-info">
                        <p class="card-title">${card.titulo || 'Sem Título'}</p>
                        <h3 class="card-value">${card.valor === 0 ? '0' : (card.valor || '-')}</h3>
                    </div>
                 `;
                 cardGrid.appendChild(cardElement);
             });
        } else if (cardGrid) {
            cardGrid.innerHTML = '<p style="text-align: center; color: #666;">Nenhum card disponível.</p>';
        }

        if (alertSection && data.alertas && data.alertas.length > 0) {
             const alert = data.alertas[0]; // Nível 1 só vê alertas do nível 1
             const alertClass = alert.cor ? `${alert.cor}-alert` : 'info-alert';
             alertSection.className = `dashboard-alert ${alertClass}`;
             alertSection.innerHTML = `
                <i class="${alert.icone || 'fas fa-bell'} alert-icon"></i>
                <div>
                    <h4>${alert.titulo || 'Alerta'}</h4>
                    <p>${alert.valor || 'Informação importante.'}</p>
                </div>
             `;
              alertSection.style.display = 'flex';
        } else if (alertSection) {
            alertSection.style.display = 'none';
        }
    } else if (cardGrid) {
         cardGrid.innerHTML = '<p style="text-align: center; color: #666;">Nenhum dado para exibir.</p>';
    }
}


function logout() {
    console.log("Executando logout...");
    stopCamera();

    if (dashboardContainer) dashboardContainer.classList.remove('visible');
    if (loginContainer) loginContainer.classList.add('visible');

    document.querySelectorAll('.dashboard-level-screen').forEach(screen => {
        screen.classList.remove('active');
    });

    document.body.classList.remove('authenticated');

    toggleForm('login');
    updateStatus('Logout realizado com sucesso.', 'success');
}

async function registerUser() {
    console.log("Iniciando registro...");
    // Pega os valores dos campos
    const nome = document.getElementById('nome')?.value;
    const email = document.getElementById('registerEmail')?.value;
    const senha = document.getElementById('registerPassword')?.value;
    const confirmaSenha = document.getElementById('confirmPassword')?.value;
    const nivelAcesso = document.getElementById('nivelAcesso')?.value;

    // Validações básicas
    if (!nome || !email || !senha || !confirmaSenha || !nivelAcesso) {
        updateStatus('Por favor, preencha todos os campos.', 'error');
        return;
    }
    if (senha !== confirmaSenha) {
        updateStatus('As senhas não coincidem.', 'error');
        return;
    }

    // Validação de email simples (pode ser melhorada)
    if (!/\S+@\S+\.\S+/.test(email)) {
         updateStatus('Por favor, insira um e-mail válido.', 'error');
         return;
    }
     // Validação de senha (ex: mínimo 6 caracteres)
     if (senha.length < 6) {
          updateStatus('A senha deve ter pelo menos 6 caracteres.', 'error');
          return;
     }


    const context = getRegisterContext();
    if (!context || !registerVideo) { // Verifica registerVideo também
        updateStatus('Erro ao inicializar câmera para registro.', 'error');
        return;
    }

    showLoading(true);
    updateStatus('Verificando disponibilidade e rosto...', 'info');

    // Para o feedback em tempo real durante a verificação/captura
     if (feedbackLoopId) {
        cancelAnimationFrame(feedbackLoopId);
        feedbackLoopId = null;
    }
     if (currentFeedbackElement) {
        currentFeedbackElement.textContent = 'Verificando...';
        currentFeedbackElement.className = 'camera-feedback info';
    }


    try {
         // Verifica se nome ou email já existem ANTES da biometria
         const userCheckResponse = await fetch(`${API_BASE_URL}/check-user-data`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nome: nome, email: email }) // Verifica ambos
        });
        const userCheckResult = await userCheckResponse.json();
        if (userCheckResult.success && userCheckResult.exists) {
            showLoading(false);
             updateStatus(`${userCheckResult.field === 'nome' ? 'Nome' : 'E-mail'} já está em uso.`, 'warning');
              // Reinicia feedback se falhar aqui
             if (currentFeedbackElement && registerVideo && stream) startRealtimeFeedback(registerVideo, currentFeedbackElement);
             return;
        } else if (!userCheckResult.success) {
              console.warn("Falha na verificação de nome/email, continuando registro..."); // Não bloqueia, mas avisa
        }


        // Verifica existência do rosto
        const faceCheckImage = captureImage(registerVideo, registerCanvas, context);
        if (!faceCheckImage) {
            throw new Error("Não foi possível capturar imagem para verificação de rosto.");
        }
        const checkResponse = await fetch(`${API_BASE_URL}/check-face-existence`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: faceCheckImage })
        });
        const checkResult = await checkResponse.json();

        if (checkResult.success && checkResult.exists) {
            showLoading(false);
            updateStatus('Este rosto já está cadastrado.', 'warning');
             // Reinicia feedback
             if (currentFeedbackElement && registerVideo && stream) startRealtimeFeedback(registerVideo, currentFeedbackElement);
            return;
        } else if (!checkResult.success) {
            // Se a verificação falhar (ex: rosto não detectado), avisa mas permite continuar?
            showLoading(false);
            updateStatus(`Erro na verificação inicial: ${checkResult.message}`, 'error');
             // Reinicia feedback
             if (currentFeedbackElement && registerVideo && stream) startRealtimeFeedback(registerVideo, currentFeedbackElement);
             return;
        }

        // Se passou nas verificações, captura as imagens
        updateStatus('Capturando imagens biométricas...', 'info');
        // Mostra feedback de captura no mesmo elemento
        if(currentFeedbackElement) {
            currentFeedbackElement.textContent = 'Capturando...';
            currentFeedbackElement.className = 'camera-feedback info';
        }

        const imagesDataList = await captureMultipleImages(registerVideo, registerCanvas, context, 5, 400); // Intervalo um pouco maior

        if (imagesDataList.length < 3) { // Exige pelo menos 3 imagens boas
            throw new Error(`Não foi possível capturar imagens suficientes (${imagesDataList.length}/5). Verifique a câmera e posicionamento.`);
        }

        updateStatus('Processando registro...', 'info');
         if(currentFeedbackElement) {
             currentFeedbackElement.textContent = 'Processando...';
         }

        // Envia para o backend
        const response = await fetch(`${API_BASE_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                nome,
                email,
                senha,
                confirma_senha: confirmaSenha,
                nivel_acesso: parseInt(nivelAcesso),
                images: imagesDataList // Envia a lista de imagens base64
            })
        });
        const result = await response.json();

        showLoading(false);
        if (result.success) {
            updateStatus(result.message, 'success');
             // Limpa feedback visual
             if (currentFeedbackElement) {
                 currentFeedbackElement.textContent = '';
                 currentFeedbackElement.className = 'camera-feedback';
             }
            setTimeout(() => toggleForm('login'), 2000); // Volta para login após sucesso
        } else {
             // Mostra erro e reinicia feedback
            updateStatus(`Erro no registro: ${result.message}`, 'error');
             if (currentFeedbackElement && registerVideo && stream) startRealtimeFeedback(registerVideo, currentFeedbackElement);
        }
    } catch (error) {
        showLoading(false);
        updateStatus(`Erro: ${error.message}`, 'error');
        console.error("Erro detalhado ao registrar: ", error);
         // Tenta reiniciar feedback se a câmera ainda estiver ativa
         if (currentFeedbackElement && registerVideo && stream) {
             startRealtimeFeedback(registerVideo, currentFeedbackElement);
         }
    }
}


async function authenticateUserWithEmail() {
    const email = document.getElementById('loginEmail')?.value;
    const senha = document.getElementById('loginPassword')?.value;

    if (!email || !senha) {
        updateStatus('Por favor, preencha e-mail e senha.', 'error');
        return;
    }
     if (!/\S+@\S+\.\S+/.test(email)) {
         updateStatus('Formato de e-mail inválido.', 'error');
         return;
     }

    showLoading(true);
    updateStatus('Autenticando...', 'info');

    try {
        const response = await fetch(`${API_BASE_URL}/login-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, senha })
        });
        const result = await response.json();
        console.log("Resultado login email:", result);

        showLoading(false);
        if (result.success && result.user) {
            updateStatus(result.message, 'success');
            document.body.classList.add('authenticated');
            showDashboard(result.user.nivel_acesso, result.user);
        } else {
            updateStatus(`Falha no login: ${result.message || 'Credenciais inválidas.'}`, 'error');
        }
    } catch (error) {
        showLoading(false);
        updateStatus(`Erro de conexão: ${error.message}`, 'error');
        console.error("Erro ao autenticar com e-mail:", error);
    }
}

// Função para verificação de dados do usuário (com debounce)
async function checkUserData(field, value) {
    if (!value) return;

    console.log(`Verificando ${field}: ${value}`);

    try {
        const data = {};
        if (field === 'nome') data.nome = value;
        else if (field === 'email') data.email = value;
        else return;

        const response = await fetch(`${API_BASE_URL}/check-user-data`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await response.json();
        console.log(`Resultado verificação ${field}:`, result);

        if (result.success && result.exists) {
            updateStatus(`${field === 'nome' ? 'Nome' : 'E-mail'} já está em uso.`, 'warning');
        } else if (result.success && !result.exists) {
             updateStatus(`${field === 'nome' ? 'Nome' : 'E-mail'} disponível.`, 'success'); // Mostra sucesso rapidamente
        } else if (!result.success) {
             console.warn(`Falha na API /check-user-data: ${result.message}`);
        }
    } catch (error) {
        console.error(`Erro ao verificar ${field}: `, error);
    }
}


// Listeners de evento
document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM Carregado. Inicializando...");
    document.querySelectorAll('.page-container').forEach(container => {
        container.classList.remove('visible');
    });
    document.querySelectorAll('.dashboard-level-screen').forEach(screen => {
        screen.classList.remove('active');
    });

    if (loginContainer) {
        loginContainer.classList.add('visible');
        toggleForm('login');
    } else {
         console.error("Container de login não encontrado!");
    }


    // Adiciona listeners para todos os botões/links de logout
    document.querySelectorAll('.logout-link').forEach(button => {
        button.addEventListener('click', (e) => {
            e.preventDefault();
            logout();
        });
    });

    // Listeners para verificação de nome e email em tempo real (com debounce)
    const nomeInput = document.getElementById('nome');
    if (nomeInput) {
        nomeInput.addEventListener('input', (e) => {
            clearTimeout(nomeInputTimer);
            const nome = e.target.value.trim();
            if (nome.length > 2) { // Verifica só após alguns caracteres
                nomeInputTimer = setTimeout(() => {
                    checkUserData('nome', nome);
                }, DEBOUNCE_TIME);
            }
        });
    }

    const emailInput = document.getElementById('registerEmail');
    if (emailInput) {
        emailInput.addEventListener('input', (e) => {
            clearTimeout(emailInputTimer);
            const email = e.target.value.trim();
            // Verifica formato básico antes de chamar API
            if (email.length > 5 && email.includes('@')) {
                emailInputTimer = setTimeout(() => {
                    checkUserData('email', email);
                }, DEBOUNCE_TIME);
            }
        });
    }

     // Listener para o botão de conceder permissão da câmera
     const grantButton = document.querySelector('#cameraPermissionModal .primary-btn');
     if (grantButton) {
         grantButton.addEventListener('click', grantCameraPermission);
     } else {
         console.warn("Botão de permissão da câmera não encontrado.");
     }

});

// Limpeza ao sair da página
window.addEventListener('beforeunload', () => {
    console.log("Página sendo descarregada. Parando câmera...");
    stopCamera(); // Garante que a câmera seja desligada
});
