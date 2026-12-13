/**
 * Timer de Descanso Flutuante (v1)
 * 
 * Responsabilidades:
 * - Conta o tempo decorrido a partir do ✓
 * - Padrão 90s de referência, sem notificações sonoras/push intrusivas
 * - Cálculo resiliente baseado em timestamp real (preserva exatidão ao fechar/reabrir tela)
 * - Botões ergonômicos 'Pular' e '+30s' (alvo de toque >= 44px)
 * - Posicionado perto da base sem cobrir os checks (✓) nem a navegação (Próximo)
 */

/**
 * Formata segundos em formato mm:ss
 * @param {number} segundos
 * @returns {string}
 */
export function formatarTempo(segundos) {
  if (typeof segundos !== 'number' || isNaN(segundos) || segundos < 0) {
    return '00:00';
  }
  const min = Math.floor(segundos / 60);
  const sec = Math.floor(segundos % 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Calcula os segundos decorridos desde um timestamp de início
 * @param {number} timestampInicio
 * @param {number} [agora=Date.now()]
 * @returns {number}
 */
export function calcularTempoDecorrido(timestampInicio, agora = Date.now()) {
  if (!timestampInicio || isNaN(timestampInicio)) return 0;
  const diferencaMs = agora - timestampInicio;
  return Math.max(0, Math.floor(diferencaMs / 1000));
}

/**
 * Computa o status atual do descanso
 * @param {number} timestampInicio
 * @param {number} [duracaoRefSegundos=90]
 * @param {number} [agora=Date.now()]
 * @returns {Object}
 */
export function calcularStatusTimer(timestampInicio, duracaoRefSegundos = 90, agora = Date.now()) {
  const duracao = duracaoRefSegundos || 90;
  const tempoDecorrido = calcularTempoDecorrido(timestampInicio, agora);
  const atingiuReferencia = tempoDecorrido >= duracao;

  return {
    tempoDecorrido,
    duracaoRefSegundos: duracao,
    atingiuReferencia,
    textoTempo: formatarTempo(tempoDecorrido),
    textoReferencia: formatarTempo(duracao),
    textoFormatado: `${formatarTempo(tempoDecorrido)} / ${formatarTempo(duracao)}`
  };
}

let activeTimerInterval = null;

/**
 * Controla e renderiza o timer flutuante no DOM
 * @param {Object} options
 * @param {HTMLElement} options.containerEl
 * @param {number} options.timestampInicio
 * @param {number} [options.duracaoRefSegundos=90]
 * @param {Function} [options.onAtualizar]
 * @param {Function} [options.onPular]
 * @param {Function} [options.onMais30]
 * @returns {{ parar: Function, getStatus: Function }}
 */
export function renderTimerDescanso({
  containerEl,
  timestampInicio,
  duracaoRefSegundos = 90,
  onAtualizar,
  onPular,
  onMais30
}) {
  if (activeTimerInterval) {
    clearInterval(activeTimerInterval);
    activeTimerInterval = null;
  }

  let refAtual = duracaoRefSegundos || 90;

  let hostEl = containerEl.querySelector('#timer-descanso-container');
  if (!hostEl) {
    hostEl = document.createElement('div');
    hostEl.id = 'timer-descanso-container';
    hostEl.className = 'timer-descanso-container';
    containerEl.appendChild(hostEl);
  }

  function atualizarUI() {
    const status = calcularStatusTimer(timestampInicio, refAtual);
    const atingiu = status.atingiuReferencia;

    hostEl.innerHTML = `
      <aside class="timer-descanso-flutuante ${atingiu ? 'timer-atingido' : ''}" aria-label="Timer de descanso">
        <div class="timer-info">
          <span class="timer-icone" aria-hidden="true">⏱️</span>
          <div class="timer-detalhes">
            <span class="timer-label">Descanso</span>
            <span class="timer-contador" id="timer-contador-texto">${status.textoFormatado}</span>
          </div>
        </div>
        <div class="timer-acoes">
          <button type="button" class="btn-timer-acao btn-timer-mais30" id="btn-timer-mais30" aria-label="Adicionar 30 segundos ao descanso">+30s</button>
          <button type="button" class="btn-timer-acao btn-timer-pular" id="btn-timer-pular" aria-label="Pular descanso">Pular</button>
        </div>
      </aside>
    `;

    hostEl.querySelector('#btn-timer-mais30')?.addEventListener('click', (e) => {
      e.stopPropagation();
      refAtual += 30;
      atualizarUI();
      onMais30?.(refAtual);
    });

    hostEl.querySelector('#btn-timer-pular')?.addEventListener('click', (e) => {
      e.stopPropagation();
      parar();
      onPular?.();
    });

    onAtualizar?.(status);
  }

  function parar() {
    if (activeTimerInterval) {
      clearInterval(activeTimerInterval);
      activeTimerInterval = null;
    }
    if (hostEl) {
      hostEl.innerHTML = '';
    }
  }

  atualizarUI();
  activeTimerInterval = setInterval(atualizarUI, 1000);

  return {
    parar,
    getStatus: () => calcularStatusTimer(timestampInicio, refAtual)
  };
}
