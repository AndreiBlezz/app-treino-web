/**
 * Folha Inferior (Bottom Sheet) de Seleção de Equipamento / Variantes
 */

/**
 * Retorna a lista de equipamentos disponíveis para o exercício
 * @param {Object} exercicio
 * @returns {string[]}
 */
export function obterListaEquipamentos(exercicio) {
  if (Array.isArray(exercicio?.variantes) && exercicio.variantes.length > 0) {
    return [...exercicio.variantes];
  }
  return ['Padrão'];
}

/**
 * Formata o texto de referência do equipamento base a partir do último treino
 * @param {Object} exercicio
 * @param {Object|null} ultimaSessaoBaseItem
 * @returns {string|null}
 */
export function formatarTextoBase(exercicio, ultimaSessaoBaseItem) {
  if (!ultimaSessaoBaseItem) return null;

  if (typeof ultimaSessaoBaseItem === 'string') {
    return ultimaSessaoBaseItem;
  }

  const series = ultimaSessaoBaseItem.series || [];
  if (series.length === 0) return null;

  const equipOriginal = ultimaSessaoBaseItem.variante || exercicio?.variantes?.[0] || 'Base';
  const tipo = exercicio?.tipo || exercicio?.tipoExercicio || 'carga_reps';

  if (tipo === 'tempo') {
    const maiorTempo = Math.max(...series.map(s => s.tempoSeg ?? s.reps ?? 0));
    return `${equipOriginal} ${maiorTempo}s`;
  }

  if (tipo === 'distancia') {
    const maiorDist = Math.max(...series.map(s => s.distanciaM ?? s.reps ?? 0));
    const cargas = series.map(s => s.cargaKg).filter(c => typeof c === 'number');
    const cargaStr = cargas.length > 0 ? `${Math.max(...cargas)}kg×` : '';
    return `${equipOriginal} ${cargaStr}${maiorDist}m`;
  }

  if (tipo === 'elastico') {
    const maiorReps = Math.max(...series.map(s => s.reps ?? 0));
    return `${equipOriginal} ${maiorReps} reps`;
  }

  // carga_reps
  const cargas = series.map(s => s.cargaKg).filter(c => typeof c === 'number');
  const maiorCarga = cargas.length > 0 ? Math.max(...cargas) : 0;
  const seriesNaMaiorCarga = series.filter(s => s.cargaKg === maiorCarga);
  const reps = seriesNaMaiorCarga.length > 0 ? Math.max(...seriesNaMaiorCarga.map(s => s.reps)) : (exercicio?.repsMax || 10);

  return `${equipOriginal} ${maiorCarga}kg×${reps}`;
}

/**
 * Renderiza a folha inferior (bottom sheet) de seleção de equipamento
 * @param {Object} params
 * @param {HTMLElement} params.containerEl
 * @param {Object} params.exercicio
 * @param {string} params.varianteAtual
 * @param {Function} params.onSelecionarVariante
 * @param {Function} params.onFechar
 */
export function renderVariantesSheet({
  containerEl,
  exercicio,
  varianteAtual,
  onSelecionarVariante,
  onFechar
}) {
  const equipamentos = obterListaEquipamentos(exercicio);

  // Remove qualquer sheet aberto anteriormente
  const sheetExistente = containerEl.querySelector('#sheet-variantes-wrapper');
  if (sheetExistente) sheetExistente.remove();

  const wrapper = document.createElement('div');
  wrapper.id = 'sheet-variantes-wrapper';
  wrapper.innerHTML = `
    <div class="sheet-overlay sheet-variantes-overlay" id="sheet-variantes-overlay"></div>
    <div class="sheet-exercicios sheet-variantes bottom-sheet" id="sheet-variantes" role="dialog" aria-modal="true" aria-label="Equipamentos equivalentes">
      <div class="sheet-header">
        <span class="sheet-titulo">Equipamentos equivalentes</span>
        <button type="button" class="btn-fechar-sheet" id="btn-fechar-variantes" aria-label="Fechar">✕</button>
      </div>
      <div class="sheet-lista sheet-lista-variantes" id="sheet-lista-variantes">
        ${equipamentos.map(eq => `
          <button
            type="button"
            class="sheet-item-variante ${eq === varianteAtual ? 'variante-ativa' : ''}"
            data-variante="${eq}"
          >
            <span class="variante-item-nome">${eq}</span>
            ${eq === varianteAtual ? '<span class="badge-atual">Atual</span>' : ''}
          </button>
        `).join('')}

        <button
          type="button"
          class="sheet-item-variante btn-variante-outro"
          id="btn-opcao-outro-variante"
        >
          <span class="variante-item-nome">Outro (digitar)...</span>
        </button>

        <div class="box-outro-variante" id="box-outro-variante" style="display: none;">
          <input
            type="text"
            id="input-outro-variante"
            class="input-outro-variante"
            placeholder="Nome do equipamento..."
            aria-label="Nome do equipamento"
          />
          <button
            type="button"
            id="btn-confirmar-outro-variante"
            class="btn-confirmar-outro"
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  `;

  containerEl.appendChild(wrapper);

  const fechar = () => {
    wrapper.remove();
    onFechar?.();
  };

  wrapper.querySelector('#btn-fechar-variantes')?.addEventListener('click', fechar);
  wrapper.querySelector('#sheet-variantes-overlay')?.addEventListener('click', fechar);

  // 1 toque escolhe e fecha
  const botoesOpcao = wrapper.querySelectorAll('.sheet-item-variante[data-variante]');
  botoesOpcao.forEach(btn => {
    btn.addEventListener('click', () => {
      const varianteEscolhida = btn.getAttribute('data-variante');
      wrapper.remove();
      onSelecionarVariante(varianteEscolhida);
    });
  });

  // Opção Outro (digitar)
  const btnOutro = wrapper.querySelector('#btn-opcao-outro-variante');
  const boxOutro = wrapper.querySelector('#box-outro-variante');
  const inputOutro = wrapper.querySelector('#input-outro-variante');
  const btnConfirmarOutro = wrapper.querySelector('#btn-confirmar-outro-variante');

  btnOutro?.addEventListener('click', () => {
    if (boxOutro) {
      boxOutro.style.display = boxOutro.style.display === 'none' ? 'flex' : 'none';
      if (boxOutro.style.display === 'flex') {
        inputOutro?.focus();
      }
    }
  });

  const confirmarOutro = () => {
    const valor = inputOutro?.value?.trim();
    if (valor) {
      wrapper.remove();
      onSelecionarVariante(valor);
    }
  };

  btnConfirmarOutro?.addEventListener('click', confirmarOutro);
  inputOutro?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      confirmarOutro();
    }
  });

  return {
    fechar
  };
}
