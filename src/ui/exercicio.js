/**
 * Tela 2 — Execução do Exercício e Registro de Séries (v1)
 */

import { calcularProgressao } from '../domain/progressao.js';
import {
  getSessao,
  getExercicio,
  getExercicios,
  getUltimaSessaoDoExercicio,
  salvarSerieSessao,
  salvarVarianteItemSessao,
  atualizarExercicioAtualIndex,
  concluirSessao,
  salvarDorExercicio,
  salvarTimerDescanso,
  atualizarSessao
} from '../db.js';
import { renderTimerDescanso } from './timer.js';
import { renderVariantesSheet, formatarTextoBase } from './variantes-sheet.js';


export const LOCAIS_DOR_PADRAO = ['Joelho direito', 'Joelho esquerdo', 'Ombro direito', 'Ombro esquerdo', 'Punho', 'Outro'];

/**
 * Formata registro de dor para armazenamento na sessão
 * @param {string|null} local
 * @returns {{ sim: boolean, local: string|null }}
 */
export function formatarRegistroDor(local) {
  if (!local) {
    return { sim: false, local: null };
  }
  return { sim: true, local };
}


/**
 * Formata o texto de histórico da última sessão para exibição no card
 * @param {Object|null} sessaoItem - ItemSessao da última sessão
 * @param {string|null} dataIso - Data ISO da última sessão
 * @param {string|null} [referencia] - Texto de referência opcional para variante sem histórico
 * @returns {{ temHistorico: boolean, textoFormatado: string }}
 */
export function formatarHistoricoUltimaSessao(sessaoItem, dataIso, referencia = null, tipo = 'carga_reps') {
  if (!sessaoItem || !sessaoItem.series || sessaoItem.series.length === 0) {
    if (referencia) {
      let refTexto = referencia;
      if (refTexto.startsWith('Base:')) {
        // mantém
      } else if (refTexto.startsWith('Ref.')) {
        refTexto = refTexto.replace(/^Ref\.\s*/, 'Base: ');
      } else {
        refTexto = `Base: ${refTexto}`;
      }
      return {
        temHistorico: false,
        textoFormatado: `Sem histórico neste equipamento (${refTexto})`
      };
    }
    return {
      temHistorico: false,
      textoFormatado: 'Sem histórico neste equipamento'
    };
  }

  // Formata data DD/MM
  let dataFormatada = '';
  if (dataIso) {
    const data = new Date(dataIso);
    const dia = String(data.getDate()).padStart(2, '0');
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    dataFormatada = `${dia}/${mes}`;
  }

  const series = sessaoItem.series;
  const temLado = series.some(s => !!s.lado);

  if (tipo === 'tempo') {
    let textoSeries = '';
    if (temLado) {
      const seriesD = series.filter(s => s.lado === 'D').map(s => `${s.tempoSeg ?? s.reps}s`).join(', ');
      const seriesE = series.filter(s => s.lado === 'E').map(s => `${s.tempoSeg ?? s.reps}s`).join(', ');
      textoSeries = `D: ${seriesD} | E: ${seriesE}`;
    } else {
      textoSeries = series.map(s => `${s.tempoSeg ?? s.reps}s`).join(', ');
    }
    const textoFormatado = dataFormatada ? `${dataFormatada}: ${textoSeries}` : textoSeries;
    return { temHistorico: true, textoFormatado };
  }

  if (tipo === 'distancia') {
    const cargasDistintas = [...new Set(series.map(s => s.cargaKg))];
    const partes = cargasDistintas.map(carga => {
      const seriesNaCarga = series.filter(s => s.cargaKg === carga);
      const prefix = typeof carga === 'number' ? `${carga}kg × ` : '';
      if (temLado) {
        const seriesD = seriesNaCarga.filter(s => s.lado === 'D').map(s => `${s.distanciaM ?? s.reps}m`).join(', ');
        const seriesE = seriesNaCarga.filter(s => s.lado === 'E').map(s => `${s.distanciaM ?? s.reps}m`).join(', ');
        return `${prefix}D: ${seriesD} | E: ${seriesE}`;
      }
      const distStr = seriesNaCarga.map(s => `${s.distanciaM ?? s.reps}m`).join(', ');
      return `${prefix}${distStr}`;
    });
    const textoSeries = partes.join(' | ');
    const textoFormatado = dataFormatada ? `${dataFormatada}: ${textoSeries}` : textoSeries;
    return { temHistorico: true, textoFormatado };
  }

  if (tipo === 'elastico') {
    let textoSeries = '';
    if (temLado) {
      const repsD = series.filter(s => s.lado === 'D').map(s => s.reps).join(', ');
      const repsE = series.filter(s => s.lado === 'E').map(s => s.reps).join(', ');
      textoSeries = `D: ${repsD} | E: ${repsE} reps`;
    } else {
      textoSeries = `${series.map(s => s.reps).join(', ')} reps`;
    }
    const textoFormatado = dataFormatada ? `${dataFormatada}: ${textoSeries}` : textoSeries;
    return { temHistorico: true, textoFormatado };
  }

  // Agrupa séries por carga: ex: 20kg × 10, 10, 9 ou 12kg × D: 10, 10, 10 | E: 10, 9, 8
  const cargasDistintas = [...new Set(series.map(s => s.cargaKg))];

  const partes = cargasDistintas.map(carga => {
    const seriesNaCarga = series.filter(s => s.cargaKg === carga);
    if (temLado) {
      const seriesD = seriesNaCarga.filter(s => s.lado === 'D');
      const seriesE = seriesNaCarga.filter(s => s.lado === 'E');
      const repsD = seriesD.map(s => s.reps).join(', ');
      const repsE = seriesE.map(s => s.reps).join(', ');
      if (repsD && repsE) {
        return `${carga}kg × D: ${repsD} | E: ${repsE}`;
      } else if (repsD) {
        return `${carga}kg × D: ${repsD}`;
      } else if (repsE) {
        return `${carga}kg × E: ${repsE}`;
      }
    }
    const repsStr = seriesNaCarga.map(s => s.reps).join(', ');
    return `${carga}kg × ${repsStr}`;
  });

  const textoSeries = partes.join(' | ');
  const textoFormatado = dataFormatada ? `${dataFormatada}: ${textoSeries}` : textoSeries;

  return {
    temHistorico: true,
    textoFormatado
  };
}

/**
 * Calcula as metas da sessão atual com base na progressão
 * @param {Object} exercicio
 * @param {Object|null} sessaoAnteriorItem
 * @param {string} variante
 * @param {string|null} [referencia=null]
 * @returns {Object}
 */
export function calcularMetasExercicio(exercicio, sessaoAnteriorItem, variante, referencia = null) {
  const prog = calcularProgressao(exercicio, sessaoAnteriorItem, { variante }, referencia);

  if (prog.semHistorico) {
    return {
      semHistorico: true,
      subirCarga: false,
      subirTempo: false,
      subirDistancia: false,
      progredir: false,
      cargaSugerida: null,
      tempoSugerido: null,
      distanciaSugerida: null,
      textoSugestao: prog.textoReferencia || 'Sem histórico neste equipamento',
      series: []
    };
  }

  const tipo = exercicio?.tipo || exercicio?.tipoExercicio || 'carga_reps';
  let textoSugestao = prog.textoSugestao || '';
  if (!textoSugestao) {
    if (tipo === 'carga_reps') {
      if (prog.subirCarga) {
        const repsMin = exercicio.repsMin ?? 8;
        textoSugestao = `Subir carga: ${prog.cargaSugerida}kg (meta: ${repsMin} reps)`;
      } else {
        textoSugestao = `Manter carga: ${prog.cargaSugerida}kg (buscar +1 rep)`;
      }
    }
  }

  return {
    semHistorico: false,
    subirCarga: !!prog.subirCarga,
    subirTempo: !!prog.subirTempo,
    subirDistancia: !!prog.subirDistancia,
    progredir: !!prog.progredir,
    saltoGrande: prog.saltoGrande || false,
    cargaSugerida: prog.cargaSugerida,
    tempoSugerido: prog.tempoSugerido,
    distanciaSugerida: prog.distanciaSugerida,
    textoSugestao,
    series: prog.series || []
  };
}

/**
 * Prepara as linhas de séries para exibição e controle na UI
 * @param {number} numSeries
 * @param {Array} seriesExecutadas
 * @param {Array} seriesMetas
 * @param {boolean} [isUnilateral=false]
 * @param {string} [tipo='carga_reps']
 * @returns {Array}
 */
export function prepararLinhasSeries(numSeries, seriesExecutadas = [], seriesMetas = [], isUnilateral = false, tipo = 'carga_reps') {
  const linhas = [];

  if (isUnilateral) {
    for (let i = 1; i <= numSeries; i++) {
      const executadaD = seriesExecutadas.find(s => s.numero === i && s.lado === 'D');
      const executadaE = seriesExecutadas.find(s => s.numero === i && s.lado === 'E');
      const metaD = seriesMetas.find(s => s.numero === i && s.lado === 'D');
      const metaE = seriesMetas.find(s => s.numero === i && s.lado === 'E');

      const concluidaD = !!executadaD;
      const concluidaE = !!executadaE;

      if (tipo === 'tempo') {
        const tempoD = executadaD ? (executadaD.tempoSeg ?? executadaD.reps) : (metaD && (metaD.tempoSeg !== undefined || metaD.reps !== undefined) ? (metaD.tempoSeg ?? metaD.reps) : '');
        const tempoE = executadaE ? (executadaE.tempoSeg ?? executadaE.reps) : (executadaD ? (executadaD.tempoSeg ?? executadaD.reps) : (metaE && (metaE.tempoSeg !== undefined || metaE.reps !== undefined) ? (metaE.tempoSeg ?? metaE.reps) : tempoD));
        linhas.push({
          numero: i,
          tipo,
          isUnilateral: true,
          concluida: concluidaD && concluidaE,
          tempoSeg: tempoD,
          cargaKg: null,
          ladoD: {
            numero: i,
            lado: 'D',
            concluida: concluidaD,
            tempoSeg: tempoD,
            reps: tempoD,
            cargaKg: null,
            foiAFalha: executadaD?.foiAFalha || false,
            rir: executadaD?.rir ?? null
          },
          ladoE: {
            numero: i,
            lado: 'E',
            concluida: concluidaE,
            bloqueado: !concluidaD,
            tempoSeg: tempoE,
            reps: tempoE,
            cargaKg: null,
            foiAFalha: executadaE?.foiAFalha || false,
            rir: executadaE?.rir ?? null
          }
        });
        continue;
      }

      if (tipo === 'distancia') {
        const distD = executadaD ? (executadaD.distanciaM ?? executadaD.reps) : (metaD && (metaD.distanciaM !== undefined || metaD.reps !== undefined) ? (metaD.distanciaM ?? metaD.reps) : '');
        const cargaD = executadaD ? executadaD.cargaKg : (metaD && metaD.cargaKg !== undefined ? metaD.cargaKg : '');
        const distE = executadaE ? (executadaE.distanciaM ?? executadaE.reps) : (metaE && (metaE.distanciaM !== undefined || metaE.reps !== undefined) ? (metaE.distanciaM ?? metaE.reps) : distD);
        const cargaE = executadaE ? executadaE.cargaKg : (executadaD ? executadaD.cargaKg : cargaD);
        linhas.push({
          numero: i,
          tipo,
          isUnilateral: true,
          concluida: concluidaD && concluidaE,
          distanciaM: distD,
          cargaKg: cargaD,
          ladoD: {
            numero: i,
            lado: 'D',
            concluida: concluidaD,
            distanciaM: distD,
            reps: distD,
            cargaKg: cargaD,
            foiAFalha: executadaD?.foiAFalha || false,
            rir: executadaD?.rir ?? null
          },
          ladoE: {
            numero: i,
            lado: 'E',
            concluida: concluidaE,
            bloqueado: !concluidaD,
            distanciaM: distE,
            reps: distE,
            cargaKg: cargaE,
            foiAFalha: executadaE?.foiAFalha || false,
            rir: executadaE?.rir ?? null
          }
        });
        continue;
      }

      if (tipo === 'elastico') {
        const repsD = executadaD ? executadaD.reps : (metaD && metaD.reps !== undefined ? metaD.reps : '');
        const repsE = executadaE ? executadaE.reps : (metaE && metaE.reps !== undefined ? metaE.reps : repsD);
        linhas.push({
          numero: i,
          tipo,
          isUnilateral: true,
          concluida: concluidaD && concluidaE,
          reps: repsD,
          cargaKg: null,
          ladoD: {
            numero: i,
            lado: 'D',
            concluida: concluidaD,
            reps: repsD,
            cargaKg: null,
            foiAFalha: executadaD?.foiAFalha || false,
            rir: executadaD?.rir ?? null
          },
          ladoE: {
            numero: i,
            lado: 'E',
            concluida: concluidaE,
            bloqueado: !concluidaD,
            reps: repsE,
            cargaKg: null,
            foiAFalha: executadaE?.foiAFalha || false,
            rir: executadaE?.rir ?? null
          }
        });
        continue;
      }

      // carga_reps (unilateral)
      const cargaD = executadaD ? executadaD.cargaKg : (metaD && metaD.cargaKg !== undefined ? metaD.cargaKg : '');
      const repsD = executadaD ? executadaD.reps : (metaD && metaD.reps !== undefined ? metaD.reps : '');

      const cargaE = executadaE
        ? executadaE.cargaKg
        : (executadaD
          ? executadaD.cargaKg
          : (metaE && metaE.cargaKg !== undefined ? metaE.cargaKg : (metaD && metaD.cargaKg !== undefined ? metaD.cargaKg : '')));
      const repsE = executadaE ? executadaE.reps : (metaE && metaE.reps !== undefined ? metaE.reps : (metaD && metaD.reps !== undefined ? metaD.reps : ''));

      linhas.push({
        numero: i,
        tipo,
        isUnilateral: true,
        concluida: concluidaD && concluidaE,
        ladoD: {
          numero: i,
          lado: 'D',
          concluida: concluidaD,
          cargaKg: cargaD,
          reps: repsD,
          foiAFalha: executadaD?.foiAFalha || false,
          rir: executadaD?.rir ?? null
        },
        ladoE: {
          numero: i,
          lado: 'E',
          concluida: concluidaE,
          bloqueado: !concluidaD,
          cargaKg: cargaE,
          reps: repsE,
          foiAFalha: executadaE?.foiAFalha || false,
          rir: executadaE?.rir ?? null
        }
      });
    }
    return linhas;
  }

  // Bilateral
  for (let i = 1; i <= numSeries; i++) {
    const executada = seriesExecutadas.find(s => s.numero === i);
    const meta = seriesMetas.find(s => s.numero === i);

    if (tipo === 'tempo') {
      const tempo = executada ? (executada.tempoSeg ?? executada.reps) : (meta && (meta.tempoSeg !== undefined || meta.reps !== undefined) ? (meta.tempoSeg ?? meta.reps) : '');
      linhas.push({
        numero: i,
        tipo,
        isUnilateral: false,
        concluida: !!executada,
        tempoSeg: tempo,
        reps: tempo,
        cargaKg: null,
        foiAFalha: executada?.foiAFalha || false,
        rir: executada?.rir ?? null
      });
      continue;
    }

    if (tipo === 'distancia') {
      const dist = executada ? (executada.distanciaM ?? executada.reps) : (meta && (meta.distanciaM !== undefined || meta.reps !== undefined) ? (meta.distanciaM ?? meta.reps) : '');
      const carga = executada ? executada.cargaKg : (meta && meta.cargaKg !== undefined ? meta.cargaKg : '');
      linhas.push({
        numero: i,
        tipo,
        isUnilateral: false,
        concluida: !!executada,
        distanciaM: dist,
        reps: dist,
        cargaKg: carga,
        foiAFalha: executada?.foiAFalha || false,
        rir: executada?.rir ?? null
      });
      continue;
    }

    if (tipo === 'elastico') {
      const reps = executada ? executada.reps : (meta && meta.reps !== undefined ? meta.reps : '');
      linhas.push({
        numero: i,
        tipo,
        isUnilateral: false,
        concluida: !!executada,
        reps,
        cargaKg: null,
        foiAFalha: executada?.foiAFalha || false,
        rir: executada?.rir ?? null
      });
      continue;
    }

    // carga_reps (bilateral)
    linhas.push({
      numero: i,
      tipo,
      isUnilateral: false,
      concluida: !!executada,
      cargaKg: executada ? executada.cargaKg : (meta && meta.cargaKg !== undefined ? meta.cargaKg : ''),
      reps: executada ? executada.reps : (meta && meta.reps !== undefined ? meta.reps : ''),
      foiAFalha: executada?.foiAFalha || false,
      rir: executada?.rir ?? null
    });
  }
  return linhas;
}

/**
 * Determina o lado ativo da sessão para exercícios unilaterais
 * @param {Array} linhasUnilaterais
 * @param {boolean} isUnilateral
 * @returns {{ numero: number|null, lado: 'D'|'E'|null, texto: string }|null}
 */
export function determinarLadoAtivo(linhasUnilaterais, isUnilateral) {
  if (!isUnilateral) return null;

  for (const linha of linhasUnilaterais) {
    if (!linha.ladoD?.concluida) {
      return {
        numero: linha.numero,
        lado: 'D',
        texto: 'DIREITO (D)'
      };
    }
    if (!linha.ladoE?.concluida) {
      return {
        numero: linha.numero,
        lado: 'E',
        texto: 'ESQUERDO (E)'
      };
    }
  }

  return {
    numero: null,
    lado: null,
    texto: 'CONCLUÍDO'
  };
}

/**
 * Calcula o resumo quantitativo de uma sessão para exibição no diálogo de conclusão
 * @param {Object} sessao
 * @returns {{ totalExercicios: number, exerciciosFeitos: number, seriesConfirmadas: number, resumoCurto: string }}
 */
export function calcularResumoSessao(sessao) {
  if (!sessao || !sessao.itens || sessao.itens.length === 0) {
    return {
      totalExercicios: 0,
      exerciciosFeitos: 0,
      seriesConfirmadas: 0,
      resumoCurto: '0 exercícios feitos • 0 séries confirmadas'
    };
  }

  const totalExercicios = sessao.itens.length;
  let exerciciosFeitos = 0;
  let seriesConfirmadas = 0;

  for (const item of sessao.itens) {
    const series = item.series || [];
    if (series.length > 0) {
      exerciciosFeitos++;
      const temLado = series.some(s => !!s.lado);
      if (temLado) {
        const numerosD = new Set(series.filter(s => s.lado === 'D').map(s => s.numero));
        const numerosE = new Set(series.filter(s => s.lado === 'E').map(s => s.numero));
        for (const num of numerosD) {
          if (numerosE.has(num)) {
            seriesConfirmadas++;
          }
        }
      } else {
        seriesConfirmadas += series.length;
      }
    }
  }

  const resumoCurto = `${exerciciosFeitos} de ${totalExercicios} exercícios feitos • ${seriesConfirmadas} séries confirmadas`;

  return {
    totalExercicios,
    exerciciosFeitos,
    seriesConfirmadas,
    resumoCurto
  };
}

/**
 * Computa o estado de séries de cada exercício do treino para exibição na gaveta/sheet
 * @param {Array} itens
 * @param {Map} exerciciosMap
 * @returns {Array<{ exercicioId: string, nome: string, totalSeries: number, seriesFeitas: number, status: 'completo'|'em_andamento'|'pendente' }>}
 */
export function calcularStatusExercicios(itens = [], exerciciosMap = new Map()) {
  return (itens || []).map(item => {
    const exInfo = exerciciosMap.get(item.exercicioId) || {};
    const totalSeries = exInfo.numSeries || 3;
    const isUnilateral = !!exInfo.unilateral;
    const series = item.series || [];

    let seriesFeitas = 0;
    if (isUnilateral) {
      const numerosD = new Set(series.filter(s => s.lado === 'D').map(s => s.numero));
      const numerosE = new Set(series.filter(s => s.lado === 'E').map(s => s.numero));
      for (const num of numerosD) {
        if (numerosE.has(num)) {
          seriesFeitas++;
        }
      }
    } else {
      seriesFeitas = series.length;
    }

    let status = 'pendente';
    if (seriesFeitas >= totalSeries) {
      status = 'completo';
    } else if (seriesFeitas > 0 || (isUnilateral && series.length > 0)) {
      status = 'em_andamento';
    }

    return {
      exercicioId: item.exercicioId,
      nome: exInfo.nome || item.exercicioId,
      totalSeries,
      seriesFeitas,
      status
    };
  });
}


/**
 * Renderiza a Tela 2 completa do Exercício
 * @param {HTMLElement} containerEl
 * @param {Object} options
 * @param {string} options.sessaoId
 * @param {number} options.exercicioIndex
 * @param {Function} options.onVoltarHome
 * @param {Function} [options.onNavegar]
 */
export async function renderTelaExercicio(containerEl, { sessaoId, exercicioIndex = 0, onVoltarHome, onNavegar }) {
  const sessao = await getSessao(sessaoId);
  if (!sessao) {
    onVoltarHome?.();
    return;
  }

  const totalExercicios = sessao.itens.length;
  const itemAtual = sessao.itens[exercicioIndex];
  const exercicio = await getExercicio(itemAtual.exercicioId);
  const varianteAtual = itemAtual.variante || exercicio?.variantes?.[0] || 'Padrão';
  const tipo = exercicio?.tipo || exercicio?.tipoExercicio || 'carga_reps';

  // Carrega todos os exercícios para o status da gaveta
  const todosExercicios = await getExercicios();
  const exerciciosMap = new Map(todosExercicios.map(e => [e.id, e]));
  const statusExercicios = calcularStatusExercicios(sessao.itens, exerciciosMap);

  // Busca histórico da mesma variante
  const historico = await getUltimaSessaoDoExercicio(exercicio.id, varianteAtual);

  let referenciaTexto = exercicio.refOriginal || null;
  if (!historico) {
    const equipOriginal = exercicio.variantes?.[0] || 'Base';
    const historicoBase = await getUltimaSessaoDoExercicio(exercicio.id, equipOriginal) || await getUltimaSessaoDoExercicio(exercicio.id);
    if (historicoBase?.item) {
      referenciaTexto = formatarTextoBase(exercicio, historicoBase.item);
    }
  }

  const infoHistorico = formatarHistoricoUltimaSessao(
    historico?.item,
    historico?.dataInicio,
    referenciaTexto,
    tipo
  );

  // Calcula metas
  const metas = calcularMetasExercicio(exercicio, historico?.item, varianteAtual, referenciaTexto);
  const numSeries = exercicio.numSeries || 3;
  const isUnilateral = !!exercicio.unilateral;
  const seriesLinhas = prepararLinhasSeries(numSeries, itemAtual.series || [], metas.series, isUnilateral, tipo);
  const ladoAtivoInfo = determinarLadoAtivo(seriesLinhas, isUnilateral);

  const dorAtual = {
    sim: !!itemAtual.dor?.sim || !!itemAtual.dor?.sentiu,
    local: itemAtual.dor?.local || null
  };


  let html = `
    <div class="screen-exercicio" id="exercicio-screen" data-sessao-id="${sessaoId}" data-exercicio-index="${exercicioIndex}">
      <!-- Barra Superior Compacta -->
      <header class="exercicio-header-top compacto">
        <div class="exercicio-topo-row">
          <button class="btn-voltar-topo" id="btn-voltar-home" aria-label="Voltar para início">← Início</button>
          <span class="exercicio-ordem">Exercício ${exercicioIndex + 1} de ${totalExercicios}</span>
          <div class="variante-seletor-box">
            <button class="btn-variante btn-variante-compacto" id="btn-variante-seletor" type="button">
              <span class="variante-label">Equipamento:</span>
              <span class="variante-nome">${varianteAtual} ▾</span>
            </button>
          </div>
        </div>
        <h1 class="exercicio-nome">${exercicio.nome}</h1>
        ${exercicio.nota ? `<p class="exercicio-nota">${exercicio.nota}</p>` : ''}
      </header>

      ${isUnilateral ? `
        <!-- Banner Lado Ativo Compacto no Topo -->
        <div class="banner-lado-ativo compacto" id="banner-lado-ativo" data-lado-ativo="${ladoAtivoInfo?.lado || (ladoAtivoInfo?.texto === 'CONCLUÍDO' ? 'concluido' : '')}">
          <span class="lado-ativo-prefixo">LADO ATIVO</span>
          <span class="lado-ativo-nome" id="lado-ativo-nome">${ladoAtivoInfo ? ladoAtivoInfo.texto : ''}</span>
        </div>
      ` : ''}

      <!-- Card da Última Vez Compacto (Linha 1: Última carga×reps, Linha 2: Meta) -->
      <div class="card-ultima-sessao compacto">
        <div class="linha-compacta-ultima">
          <span class="card-label">Última vez:</span>
          <span class="historico-texto">${infoHistorico.textoFormatado}</span>
        </div>
        <div class="sugestao-progressao compacto">
          <span class="sugestao-icone">🎯</span>
          <span class="sugestao-label">Meta:</span>
          <span class="sugestao-texto">${metas.textoSugestao}</span>
          <span class="sugestao-badge ${metas.subirCarga || metas.subirTempo || metas.subirDistancia || metas.progredir ? 'badge-subir' : ''}">
            ${metas.subirCarga ? 'Subir carga' : (metas.subirTempo ? 'Subir tempo' : (metas.subirDistancia ? 'Subir distância' : (metas.progredir ? 'Progredir' : (metas.semHistorico ? 'Livre' : 'Manter'))))}
          </span>
        </div>
      </div>

      <!-- Seção Dor ou Incômodo do Exercício -->
      <section class="secao-dor-exercicio" id="secao-dor-exercicio" aria-label="Dor ou incômodo">
        <button
          type="button"
          class="chip-dor-principal ${dorAtual.sim ? 'chip-ativo' : ''}"
          id="chip-dor-toggle"
          aria-expanded="${dorAtual.sim ? 'true' : 'false'}"
        >
          ⚠️ Dor ou incômodo ${dorAtual.sim && dorAtual.local ? `(${dorAtual.local})` : ''}
        </button>
        <div
          class="chips-dor-locais"
          id="chips-dor-locais"
          style="display: ${dorAtual.sim ? 'flex' : 'none'};"
        >
          ${LOCAIS_DOR_PADRAO.map(local => `
            <button
              type="button"
              class="chip-local-dor ${dorAtual.sim && dorAtual.local === local ? 'chip-local-ativo' : ''}"
              data-local="${local}"
            >
              ${local}
            </button>
          `).join('')}
        </div>
      </section>

      <!-- Linhas de Séries de Hoje -->
      ${isUnilateral ? `
        <div class="series-container series-container-unilateral">
          <div class="series-header-cols ${tipo === 'tempo' ? 'cols-tempo' : (tipo === 'elastico' ? 'cols-elastico' : '')}">
            <span class="col-serie">Série / Lado</span>
            ${tipo === 'tempo' ? `
              <span class="col-reps">Tempo (s)</span>
            ` : tipo === 'elastico' ? `
              <span class="col-reps">Reps</span>
            ` : tipo === 'distancia' ? `
              <span class="col-carga">Carga (kg)</span>
              <span class="col-reps">Distância (m)</span>
            ` : `
              <span class="col-carga">Carga (kg)</span>
              <span class="col-reps">Reps</span>
            `}
            <span class="col-check">OK</span>
          </div>
          ${seriesLinhas.map(s => `
            <div class="card-serie-unilateral ${s.concluida ? 'serie-concluida' : ''}" data-serie="${s.numero}">
              <div class="serie-unilateral-header">Série ${s.numero}</div>

              <!-- Linha Lado D -->
              <div
                class="linha-serie linha-lado linha-lado-d ${tipo === 'tempo' ? 'tipo-tempo' : (tipo === 'elastico' ? 'tipo-elastico' : '')} ${s.ladoD.concluida ? 'serie-concluida' : ''} ${ladoAtivoInfo?.numero === s.numero && ladoAtivoInfo?.lado === 'D' ? 'lado-ativo' : ''}"
                data-serie="${s.numero}"
                data-lado="D"
              >
                <div class="serie-numero-badge badge-lado">D</div>
                ${tipo === 'tempo' ? `
                  <div class="input-group-reps input-group-tempo">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps input-tempo"
                      data-serie="${s.numero}"
                      data-lado="D"
                      value="${s.ladoD.tempoSeg !== '' && s.ladoD.tempoSeg !== null && s.ladoD.tempoSeg !== undefined ? s.ladoD.tempoSeg : (s.ladoD.reps ?? '')}"
                      placeholder="s"
                      aria-label="Tempo em segundos para série ${s.numero} lado D"
                      ${s.ladoD.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">s</span>
                  </div>
                ` : tipo === 'elastico' ? `
                  <div class="input-group-reps">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps"
                      data-serie="${s.numero}"
                      data-lado="D"
                      value="${s.ladoD.reps ?? ''}"
                      placeholder="reps"
                      aria-label="Repetições para série ${s.numero} lado D"
                      ${s.ladoD.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">reps</span>
                  </div>
                ` : tipo === 'distancia' ? `
                  <div class="input-group-carga">
                    <input
                      type="text"
                      inputmode="decimal"
                      class="input-serie input-carga"
                      data-serie="${s.numero}"
                      data-lado="D"
                      value="${s.ladoD.cargaKg ?? ''}"
                      placeholder="kg"
                      aria-label="Carga em kg para série ${s.numero} lado D"
                      ${s.ladoD.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">kg</span>
                  </div>
                  <div class="input-group-reps input-group-distancia">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps input-distancia"
                      data-serie="${s.numero}"
                      data-lado="D"
                      value="${s.ladoD.distanciaM !== '' && s.ladoD.distanciaM !== null && s.ladoD.distanciaM !== undefined ? s.ladoD.distanciaM : (s.ladoD.reps ?? '')}"
                      placeholder="m"
                      aria-label="Distância em metros para série ${s.numero} lado D"
                      ${s.ladoD.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">m</span>
                  </div>
                ` : `
                  <div class="input-group-carga">
                    <input
                      type="text"
                      inputmode="decimal"
                      class="input-serie input-carga"
                      data-serie="${s.numero}"
                      data-lado="D"
                      value="${s.ladoD.cargaKg ?? ''}"
                      placeholder="kg"
                      aria-label="Carga em kg para série ${s.numero} lado D"
                      ${s.ladoD.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">kg</span>
                  </div>
                  <div class="input-group-reps">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps"
                      data-serie="${s.numero}"
                      data-lado="D"
                      value="${s.ladoD.reps ?? ''}"
                      placeholder="reps"
                      aria-label="Repetições para série ${s.numero} lado D"
                      ${s.ladoD.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">reps</span>
                  </div>
                `}
                <button
                  class="btn-check ${s.ladoD.concluida ? 'concluido' : ''}"
                  data-serie="${s.numero}"
                  data-lado="D"
                  aria-label="Confirmar série ${s.numero} lado D"
                  type="button"
                  ${s.ladoD.concluida ? 'disabled' : ''}
                >
                  ✓
                </button>
                <div class="linha-serie-extra">
                  <button
                    type="button"
                    class="chip-falha ${s.ladoD.foiAFalha ? 'chip-falha-ativo' : ''}"
                    data-serie="${s.numero}"
                    data-lado="D"
                    aria-pressed="${s.ladoD.foiAFalha ? 'true' : 'false'}"
                    aria-label="Até a falha na série ${s.numero} lado D"
                    ${s.ladoD.concluida ? 'disabled' : ''}
                  >
                    🔥 Até a falha
                  </button>
                </div>
              </div>

              <!-- Linha Lado E -->
              <div
                class="linha-serie linha-lado linha-lado-e ${tipo === 'tempo' ? 'tipo-tempo' : (tipo === 'elastico' ? 'tipo-elastico' : '')} ${s.ladoE.concluida ? 'serie-concluida' : ''} ${s.ladoE.bloqueado ? 'lado-bloqueado' : ''} ${ladoAtivoInfo?.numero === s.numero && ladoAtivoInfo?.lado === 'E' ? 'lado-ativo' : ''}"
                data-serie="${s.numero}"
                data-lado="E"
              >
                <div class="serie-numero-badge badge-lado">E</div>
                ${tipo === 'tempo' ? `
                  <div class="input-group-reps input-group-tempo">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps input-tempo"
                      data-serie="${s.numero}"
                      data-lado="E"
                      value="${s.ladoE.tempoSeg !== '' && s.ladoE.tempoSeg !== null && s.ladoE.tempoSeg !== undefined ? s.ladoE.tempoSeg : (s.ladoE.reps ?? '')}"
                      placeholder="s"
                      aria-label="Tempo em segundos para série ${s.numero} lado E"
                      ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">s</span>
                  </div>
                ` : tipo === 'elastico' ? `
                  <div class="input-group-reps">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps"
                      data-serie="${s.numero}"
                      data-lado="E"
                      value="${s.ladoE.reps ?? ''}"
                      placeholder="reps"
                      aria-label="Repetições para série ${s.numero} lado E"
                      ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">reps</span>
                  </div>
                ` : tipo === 'distancia' ? `
                  <div class="input-group-carga">
                    <input
                      type="text"
                      inputmode="decimal"
                      class="input-serie input-carga input-carga-e"
                      data-serie="${s.numero}"
                      data-lado="E"
                      value="${s.ladoE.cargaKg ?? ''}"
                      placeholder="kg"
                      aria-label="Carga em kg para série ${s.numero} lado E"
                      readonly
                      tabindex="-1"
                      ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">kg</span>
                  </div>
                  <div class="input-group-reps input-group-distancia">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps input-distancia"
                      data-serie="${s.numero}"
                      data-lado="E"
                      value="${s.ladoE.distanciaM !== '' && s.ladoE.distanciaM !== null && s.ladoE.distanciaM !== undefined ? s.ladoE.distanciaM : (s.ladoE.reps ?? '')}"
                      placeholder="m"
                      aria-label="Distância em metros para série ${s.numero} lado E"
                      ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">m</span>
                  </div>
                ` : `
                  <div class="input-group-carga">
                    <input
                      type="text"
                      inputmode="decimal"
                      class="input-serie input-carga input-carga-e"
                      data-serie="${s.numero}"
                      data-lado="E"
                      value="${s.ladoE.cargaKg ?? ''}"
                      placeholder="kg"
                      aria-label="Carga em kg para série ${s.numero} lado E"
                      readonly
                      tabindex="-1"
                      ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">kg</span>
                  </div>
                  <div class="input-group-reps">
                    <input
                      type="text"
                      inputmode="numeric"
                      class="input-serie input-reps"
                      data-serie="${s.numero}"
                      data-lado="E"
                      value="${s.ladoE.reps ?? ''}"
                      placeholder="reps"
                      aria-label="Repetições para série ${s.numero} lado E"
                      ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                    />
                    <span class="unit-label">reps</span>
                  </div>
                `}
                <button
                  class="btn-check ${s.ladoE.concluida ? 'concluido' : ''}"
                  data-serie="${s.numero}"
                  data-lado="E"
                  aria-label="Confirmar série ${s.numero} lado E"
                  type="button"
                  ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                >
                  ✓
                </button>
                <div class="linha-serie-extra">
                  <button
                    type="button"
                    class="chip-falha ${s.ladoE.foiAFalha ? 'chip-falha-ativo' : ''}"
                    data-serie="${s.numero}"
                    data-lado="E"
                    aria-pressed="${s.ladoE.foiAFalha ? 'true' : 'false'}"
                    aria-label="Até a falha na série ${s.numero} lado E"
                    ${s.ladoE.bloqueado || s.ladoE.concluida ? 'disabled' : ''}
                  >
                    🔥 Até a falha
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="series-container">
          <div class="series-header-cols ${tipo === 'tempo' ? 'cols-tempo' : (tipo === 'elastico' ? 'cols-elastico' : '')}">
            <span class="col-serie">Série</span>
            ${tipo === 'tempo' ? `
              <span class="col-reps">Tempo (s)</span>
            ` : tipo === 'elastico' ? `
              <span class="col-reps">Reps</span>
            ` : tipo === 'distancia' ? `
              <span class="col-carga">Carga (kg)</span>
              <span class="col-reps">Distância (m)</span>
            ` : `
              <span class="col-carga">Carga (kg)</span>
              <span class="col-reps">Reps</span>
            `}
            <span class="col-check">OK</span>
          </div>
          ${seriesLinhas.map(s => `
            <div class="linha-serie ${tipo === 'tempo' ? 'tipo-tempo' : (tipo === 'elastico' ? 'tipo-elastico' : '')} ${s.concluida ? 'serie-concluida' : ''}" data-serie="${s.numero}">
              <div class="serie-numero-badge">${s.numero}</div>
              ${tipo === 'tempo' ? `
                <div class="input-group-reps input-group-tempo">
                  <input
                    type="text"
                    inputmode="numeric"
                    class="input-serie input-reps input-tempo"
                    data-serie="${s.numero}"
                    value="${s.tempoSeg !== '' && s.tempoSeg !== null && s.tempoSeg !== undefined ? s.tempoSeg : (s.reps ?? '')}"
                    placeholder="s"
                    aria-label="Tempo em segundos para série ${s.numero}"
                    ${s.concluida ? 'disabled' : ''}
                  />
                  <span class="unit-label">s</span>
                </div>
              ` : tipo === 'elastico' ? `
                <div class="input-group-reps">
                  <input
                    type="text"
                    inputmode="numeric"
                    class="input-serie input-reps"
                    data-serie="${s.numero}"
                    value="${s.reps ?? ''}"
                    placeholder="reps"
                    aria-label="Repetições para série ${s.numero}"
                    ${s.concluida ? 'disabled' : ''}
                  />
                  <span class="unit-label">reps</span>
                </div>
              ` : tipo === 'distancia' ? `
                <div class="input-group-carga">
                  <input
                    type="text"
                    inputmode="decimal"
                    class="input-serie input-carga"
                    data-serie="${s.numero}"
                    value="${s.cargaKg ?? ''}"
                    placeholder="kg"
                    aria-label="Carga em kg para série ${s.numero}"
                    ${s.concluida ? 'disabled' : ''}
                  />
                  <span class="unit-label">kg</span>
                </div>
                <div class="input-group-reps input-group-distancia">
                  <input
                    type="text"
                    inputmode="numeric"
                    class="input-serie input-reps input-distancia"
                    data-serie="${s.numero}"
                    value="${s.distanciaM !== '' && s.distanciaM !== null && s.distanciaM !== undefined ? s.distanciaM : (s.reps ?? '')}"
                    placeholder="m"
                    aria-label="Distância em metros para série ${s.numero}"
                    ${s.concluida ? 'disabled' : ''}
                  />
                  <span class="unit-label">m</span>
                </div>
              ` : `
                <div class="input-group-carga">
                  <input
                    type="text"
                    inputmode="decimal"
                    class="input-serie input-carga"
                    data-serie="${s.numero}"
                    value="${s.cargaKg ?? ''}"
                    placeholder="kg"
                    aria-label="Carga em kg para série ${s.numero}"
                    ${s.concluida ? 'disabled' : ''}
                  />
                  <span class="unit-label">kg</span>
                </div>
                <div class="input-group-reps">
                  <input
                    type="text"
                    inputmode="numeric"
                    class="input-serie input-reps"
                    data-serie="${s.numero}"
                    value="${s.reps ?? ''}"
                    placeholder="reps"
                    aria-label="Repetições para série ${s.numero}"
                    ${s.concluida ? 'disabled' : ''}
                  />
                  <span class="unit-label">reps</span>
                </div>
              `}
              <button
                class="btn-check ${s.concluida ? 'concluido' : ''}"
                data-serie="${s.numero}"
                aria-label="Confirmar série ${s.numero}"
                type="button"
                ${s.concluida ? 'disabled' : ''}
              >
                ✓
              </button>
              <div class="linha-serie-extra">
                <button
                  type="button"
                  class="chip-falha ${s.foiAFalha ? 'chip-falha-ativo' : ''}"
                  data-serie="${s.numero}"
                  aria-pressed="${s.foiAFalha ? 'true' : 'false'}"
                  aria-label="Até a falha na série ${s.numero}"
                  ${s.concluida ? 'disabled' : ''}
                >
                  🔥 Até a falha
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      `}

      <!-- Container do Timer de Descanso Flutuante -->
      <div id="timer-descanso-container" class="timer-descanso-container"></div>


      <!-- Rodapé Ancorado / Thumb Zone -->
      <nav class="thumb-zone-nav">
        <button
          class="btn-nav-exercicio btn-anterior"
          id="btn-exercicio-anterior"
          type="button"
          ${exercicioIndex === 0 ? 'disabled' : ''}
        >
          ← Anterior
        </button>
        <button
          class="btn-nav-exercicio btn-gaveta"
          id="btn-abrir-gaveta"
          type="button"
          aria-label="Abrir exercícios"
        >
          📋 Exercícios (${exercicioIndex + 1}/${totalExercicios})
        </button>
        <button
          class="btn-nav-exercicio btn-proximo ${exercicioIndex === totalExercicios - 1 ? 'btn-concluir' : ''}"
          id="btn-exercicio-proximo"
          type="button"
        >
          ${exercicioIndex === totalExercicios - 1 ? 'Finalizar Treino ✓' : 'Próximo →'}
        </button>
      </nav>

      <!-- Gaveta / Sheet de Exercícios -->
      <div class="sheet-overlay" id="sheet-overlay" style="display: none;"></div>
      <div class="sheet-exercicios" id="sheet-exercicios" style="display: none;" role="dialog" aria-modal="true" aria-label="Exercícios">
        <div class="sheet-header">
          <span class="sheet-titulo">Exercícios</span>
          <button type="button" class="btn-fechar-sheet" id="btn-fechar-gaveta" aria-label="Fechar exercícios">✕</button>
        </div>
        <div class="sheet-lista" id="sheet-lista">
          ${statusExercicios.map((st, idx) => `
            <div
              class="sheet-item ${idx === exercicioIndex ? 'item-atual' : ''}"
              data-exercicio-index="${idx}"
              role="button"
              tabindex="0"
            >
              <span class="sheet-item-bolinha bolinha-${st.status}" title="${st.status}"></span>
              <div class="sheet-item-info">
                <span class="sheet-item-nome">${idx + 1}. ${st.nome}</span>
                <span class="sheet-item-detalhe">${st.seriesFeitas}/${st.totalSeries} séries confirmadas</span>
              </div>
              ${idx === exercicioIndex ? '<span class="badge-atual">Atual</span>' : ''}
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Container do Modal de Conclusão -->
      <div id="modal-concluir-container"></div>
    </div>
  `;

  containerEl.innerHTML = html;

  // Helpers locais de feedback háptico e timer
  function vibrarDispositivo() {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([100]);
      } catch (err) {
        // Silencioso em caso de bloqueio
      }
    }
  }

  let timerController = null;
  function iniciarOuAtualizarTimer(duracaoRef = 90, timestampInicio = Date.now()) {
    const timerState = {
      timestampInicio,
      duracaoRefSegundos: duracaoRef,
      ativo: true
    };
    salvarTimerDescanso(sessaoId, timerState);

    timerController = renderTimerDescanso({
      containerEl,
      timestampInicio,
      duracaoRefSegundos: duracaoRef,
      onMais30: async (novaDuracao) => {
        await salvarTimerDescanso(sessaoId, {
          timestampInicio,
          duracaoRefSegundos: novaDuracao,
          ativo: true
        });
      },
      onPular: async () => {
        await salvarTimerDescanso(sessaoId, {
          timestampInicio,
          duracaoRefSegundos: duracaoRef,
          ativo: false
        });
      }
    });
  }

  // Retomada do timer se ativo na sessão
  if (sessao.timerDescanso && sessao.timerDescanso.ativo) {
    iniciarOuAtualizarTimer(
      sessao.timerDescanso.duracaoRefSegundos || 90,
      sessao.timerDescanso.timestampInicio
    );
  }

  // Event Listeners
  // 1. Voltar para o início
  containerEl.querySelector('#btn-voltar-home')?.addEventListener('click', () => {
    onVoltarHome?.();
  });

  // 1.0 Seletor de Equipamento (Variantes Bottom Sheet)
  const btnVarianteSeletor = containerEl.querySelector('#btn-variante-seletor');
  btnVarianteSeletor?.addEventListener('click', () => {
    renderVariantesSheet({
      containerEl,
      exercicio,
      varianteAtual,
      onSelecionarVariante: async (novaVariante) => {
        if (novaVariante && novaVariante !== varianteAtual) {
          itemAtual.variante = novaVariante;
          await salvarVarianteItemSessao(sessaoId, exercicio.id, novaVariante);
          await renderTelaExercicio(containerEl, {
            sessaoId,
            exercicioIndex,
            onVoltarHome,
            onNavegar
          });
        }
      }
    });
  });

  // 1.1 Dor ou Incômodo do Exercício
  const chipDorToggle = containerEl.querySelector('#chip-dor-toggle');
  const chipsDorLocais = containerEl.querySelector('#chips-dor-locais');
  const botoesLocalDor = containerEl.querySelectorAll('.chip-local-dor');

  chipDorToggle?.addEventListener('click', async () => {
    const estaVisivel = chipsDorLocais?.style.display === 'flex';
    if (estaVisivel && dorAtual.sim) {
      dorAtual.sim = false;
      dorAtual.local = null;
      itemAtual.dor = { sim: false, local: null };
      await salvarDorExercicio(sessaoId, exercicio.id, { sim: false, local: null });
      chipDorToggle.classList.remove('chip-ativo');
      chipDorToggle.textContent = '⚠️ Dor ou incômodo';
      botoesLocalDor.forEach(b => b.classList.remove('chip-local-ativo'));
      if (chipsDorLocais) chipsDorLocais.style.display = 'none';
    } else {
      if (chipsDorLocais) {
        chipsDorLocais.style.display = estaVisivel ? 'none' : 'flex';
      }
    }
  });

  botoesLocalDor.forEach(btn => {
    btn.addEventListener('click', async () => {
      const local = btn.getAttribute('data-local');
      const jaSelecionado = btn.classList.contains('chip-local-ativo');
      if (jaSelecionado) {
        dorAtual.sim = false;
        dorAtual.local = null;
        itemAtual.dor = { sim: false, local: null };
        await salvarDorExercicio(sessaoId, exercicio.id, { sim: false, local: null });
        btn.classList.remove('chip-local-ativo');
        chipDorToggle?.classList.remove('chip-ativo');
        if (chipDorToggle) chipDorToggle.textContent = '⚠️ Dor ou incômodo';
        if (chipsDorLocais) chipsDorLocais.style.display = 'none';
      } else {
        dorAtual.sim = true;
        dorAtual.local = local;
        itemAtual.dor = { sim: true, local };
        await salvarDorExercicio(sessaoId, exercicio.id, { sim: true, local });
        botoesLocalDor.forEach(b => b.classList.remove('chip-local-ativo'));
        btn.classList.add('chip-local-ativo');
        chipDorToggle?.classList.add('chip-ativo');
        if (chipDorToggle) chipDorToggle.textContent = `⚠️ Dor ou incômodo (${local})`;
      }
    });
  });

  // 1.2 Chip Até a Falha
  const chipsFalha = containerEl.querySelectorAll('.chip-falha');
  chipsFalha.forEach(chip => {
    chip.addEventListener('click', async (e) => {
      e.stopPropagation();
      chip.classList.toggle('chip-falha-ativo');
      const ativo = chip.classList.contains('chip-falha-ativo');
      chip.setAttribute('aria-pressed', ativo ? 'true' : 'false');

      const numSerie = parseInt(chip.getAttribute('data-serie'), 10);
      const lado = chip.getAttribute('data-lado');

      if (!itemAtual.series) itemAtual.series = [];
      const serieExistente = itemAtual.series.find(s => {
        if (lado) return s.numero === numSerie && s.lado === lado;
        return s.numero === numSerie;
      });

      if (serieExistente) {
        serieExistente.foiAFalha = ativo;
        await salvarSerieSessao(sessaoId, exercicio.id, serieExistente);
      }
    });
  });

  // 2. Confirmação de Séries (✓)
  if (isUnilateral) {
    const banner = containerEl.querySelector('#banner-lado-ativo');
    const nomeLadoAtivo = containerEl.querySelector('#lado-ativo-nome');

    // Prevenção de interação e destaque visual do Lado D ao clicar em Lado E bloqueado
    const linhasE = containerEl.querySelectorAll('.linha-lado-e');
    linhasE.forEach(linhaE => {
      linhaE.addEventListener('click', (e) => {
        if (linhaE.classList.contains('lado-bloqueado')) {
          e.preventDefault();
          e.stopPropagation();
          const numSerie = linhaE.getAttribute('data-serie');
          const linhaD = containerEl.querySelector(`.linha-lado-d[data-serie="${numSerie}"]`);
          if (linhaD) {
            linhaD.classList.remove('destaque-obrigatorio');
            void linhaD.offsetWidth;
            linhaD.classList.add('destaque-obrigatorio');
            const inputD = linhaD.querySelector('input.input-carga') || linhaD.querySelector('.btn-check');
            inputD?.focus();
          }
        }
      });
    });

    const botoesCheck = containerEl.querySelectorAll('.btn-check');
    botoesCheck.forEach(btn => {
      btn.addEventListener('click', async () => {
        const numSerie = parseInt(btn.getAttribute('data-serie'), 10);
        const lado = btn.getAttribute('data-lado');
        const linha = containerEl.querySelector(`.linha-lado[data-serie="${numSerie}"][data-lado="${lado}"]`);
        const inputCarga = linha?.querySelector('input.input-carga');
        const inputReps = linha?.querySelector('input.input-reps');

        let cargaStr = inputCarga?.value?.trim().replace(',', '.') || '';
        let repsStr = inputReps?.value?.trim() || '';

        const meta = metas.series.find(s => s.numero === numSerie && s.lado === lado) || metas.series.find(s => s.numero === numSerie);

        // Se estiver vazio, tenta meta
        if (cargaStr === '' && meta && meta.cargaKg !== undefined && meta.cargaKg !== null) {
          cargaStr = String(meta.cargaKg);
        }
        if (repsStr === '') {
          if (tipo === 'tempo') {
            if (meta && (meta.tempoSeg !== undefined || meta.reps !== undefined)) repsStr = String(meta.tempoSeg ?? meta.reps);
          } else if (tipo === 'distancia') {
            if (meta && (meta.distanciaM !== undefined || meta.reps !== undefined)) repsStr = String(meta.distanciaM ?? meta.reps);
          } else {
            if (meta && meta.reps !== undefined) repsStr = String(meta.reps);
          }
        }

        const btnFalha = linha?.querySelector('.chip-falha');
        const foiAFalha = !!btnFalha?.classList.contains('chip-falha-ativo');

        let serieParaSalvar;
        if (tipo === 'tempo') {
          const tempoNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            lado,
            tempoSeg: tempoNum,
            reps: tempoNum,
            foiAFalha
          };
        } else if (tipo === 'distancia') {
          const cargaNum = cargaStr !== '' ? (parseFloat(cargaStr) || 0) : null;
          const distNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            lado,
            cargaKg: cargaNum,
            distanciaM: distNum,
            reps: distNum,
            foiAFalha
          };
        } else if (tipo === 'elastico') {
          const repsNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            lado,
            reps: repsNum,
            foiAFalha
          };
        } else {
          const cargaNum = parseFloat(cargaStr) || 0;
          const repsNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            lado,
            cargaKg: cargaNum,
            reps: repsNum,
            foiAFalha
          };
        }

        try {
          await salvarSerieSessao(sessaoId, exercicio.id, serieParaSalvar);

          // Atualiza memória local da sessão
          if (!itemAtual.series) itemAtual.series = [];
          const idx = itemAtual.series.findIndex(s => s.numero === numSerie && s.lado === lado);
          if (idx >= 0) {
            itemAtual.series[idx] = serieParaSalvar;
          } else {
            itemAtual.series.push(serieParaSalvar);
          }

          // Marca linha atual como concluída com retorno visual claro
          linha?.classList.add('serie-concluida', 'serie-confirmada-flash');
          linha?.classList.remove('lado-ativo', 'destaque-obrigatorio');
          setTimeout(() => linha?.classList.remove('serie-confirmada-flash'), 600);
          btn.classList.add('concluido');
          btn.setAttribute('disabled', 'disabled');
          if (inputCarga && cargaStr !== '' && inputCarga.value !== cargaStr) inputCarga.value = cargaStr;
          if (inputReps && repsStr !== '' && inputReps.value !== repsStr) inputReps.value = repsStr;
          inputCarga?.setAttribute('disabled', 'disabled');
          inputReps?.setAttribute('disabled', 'disabled');

          // Vibração háptica
          vibrarDispositivo();

          // Inicia timer de descanso
          iniciarOuAtualizarTimer(90, Date.now());

          if (lado === 'D') {
            // Ao confirmar o Lado D:
            const linhaE = containerEl.querySelector(`.linha-lado-e[data-serie="${numSerie}"]`);
            const inputCargaE = linhaE?.querySelector('input.input-carga');
            const inputRepsE = linhaE?.querySelector('input.input-reps');
            const btnCheckE = linhaE?.querySelector('.btn-check');

            // 1. Replicar carga informada em D para E (se aplicável)
            if (inputCargaE && serieParaSalvar.cargaKg !== undefined && serieParaSalvar.cargaKg !== null) {
              inputCargaE.value = String(serieParaSalvar.cargaKg);
              inputCargaE.removeAttribute('disabled');
              inputCargaE.setAttribute('readonly', '');
            }

            // 2. Se E não tiver reps preenchidas, sugere reps da meta ou de D
            if (inputRepsE && !inputRepsE.value) {
              const metaE = metas.series.find(s => s.numero === numSerie && s.lado === 'E');
              let valE = repsStr;
              if (metaE) {
                if (tipo === 'tempo') valE = String(metaE.tempoSeg ?? metaE.reps ?? repsStr);
                else if (tipo === 'distancia') valE = String(metaE.distanciaM ?? metaE.reps ?? repsStr);
                else valE = String(metaE.reps ?? repsStr);
              }
              inputRepsE.value = valE;
            }
            inputRepsE?.removeAttribute('disabled');

            // 3. Desbloqueia Lado E
            linhaE?.classList.remove('lado-bloqueado');
            linhaE?.classList.add('lado-ativo');
            btnCheckE?.removeAttribute('disabled');

            // 4. Transiciona foco para a ação de confirmação do Lado E
            btnCheckE?.focus();

            // 5. Atualiza banner grande no topo para Lado E
            if (banner && nomeLadoAtivo) {
              banner.setAttribute('data-lado-ativo', 'E');
              nomeLadoAtivo.textContent = 'ESQUERDO (E)';
            }
          } else if (lado === 'E') {
            // Ao confirmar Lado E:
            // 1. Conclui o card da série
            const cardSerie = containerEl.querySelector(`.card-serie-unilateral[data-serie="${numSerie}"]`);
            cardSerie?.classList.add('serie-concluida');

            // 2. Verifica se há próxima série
            const proximaLinhaD = containerEl.querySelector(`.linha-lado-d[data-serie="${numSerie + 1}"]`);
            if (proximaLinhaD) {
              proximaLinhaD.classList.add('lado-ativo');
              if (banner && nomeLadoAtivo) {
                banner.setAttribute('data-lado-ativo', 'D');
                nomeLadoAtivo.textContent = 'DIREITO (D)';
              }
              const proximoInputD = proximaLinhaD.querySelector('input.input-carga') || proximaLinhaD.querySelector('.btn-check');
              proximoInputD?.focus();
            } else {
              // Todas as séries unilaterais foram concluídas
              if (banner && nomeLadoAtivo) {
                banner.setAttribute('data-lado-ativo', 'concluido');
                nomeLadoAtivo.textContent = 'CONCLUÍDO';
              }
              const btnProximo = containerEl.querySelector('#btn-exercicio-proximo');
              if (btnProximo) {
                btnProximo.classList.add('destaque-proximo');
                btnProximo.focus();
              }
            }
          }
        } catch (err) {
          console.error('[UI] Erro ao salvar série unilateral:', err);
        }
      });
    });
  } else {
    // Bilateral
    const botoesCheck = containerEl.querySelectorAll('.btn-check');
    botoesCheck.forEach(btn => {
      btn.addEventListener('click', async () => {
        const numSerie = parseInt(btn.getAttribute('data-serie'), 10);
        const linha = containerEl.querySelector(`.linha-serie[data-serie="${numSerie}"]`);
        const inputCarga = linha?.querySelector('input.input-carga');
        const inputReps = linha?.querySelector('input.input-reps');

        let cargaStr = inputCarga?.value?.trim().replace(',', '.') || '';
        let repsStr = inputReps?.value?.trim() || '';

        const meta = metas.series.find(s => s.numero === numSerie);

        // Se estiver vazio, tenta meta
        if (cargaStr === '' && meta && meta.cargaKg !== undefined && meta.cargaKg !== null) {
          cargaStr = String(meta.cargaKg);
        }
        if (repsStr === '') {
          if (tipo === 'tempo') {
            if (meta && (meta.tempoSeg !== undefined || meta.reps !== undefined)) repsStr = String(meta.tempoSeg ?? meta.reps);
          } else if (tipo === 'distancia') {
            if (meta && (meta.distanciaM !== undefined || meta.reps !== undefined)) repsStr = String(meta.distanciaM ?? meta.reps);
          } else {
            if (meta && meta.reps !== undefined) repsStr = String(meta.reps);
          }
        }

        const btnFalha = linha?.querySelector('.chip-falha');
        const foiAFalha = !!btnFalha?.classList.contains('chip-falha-ativo');

        let serieParaSalvar;
        if (tipo === 'tempo') {
          const tempoNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            tempoSeg: tempoNum,
            reps: tempoNum,
            foiAFalha
          };
        } else if (tipo === 'distancia') {
          const cargaNum = cargaStr !== '' ? (parseFloat(cargaStr) || 0) : null;
          const distNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            cargaKg: cargaNum,
            distanciaM: distNum,
            reps: distNum,
            foiAFalha
          };
        } else if (tipo === 'elastico') {
          const repsNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            reps: repsNum,
            foiAFalha
          };
        } else {
          const cargaNum = parseFloat(cargaStr) || 0;
          const repsNum = parseInt(repsStr, 10) || 0;
          serieParaSalvar = {
            numero: numSerie,
            cargaKg: cargaNum,
            reps: repsNum,
            foiAFalha
          };
        }

        // Persistência imediata no IndexedDB
        try {
          await salvarSerieSessao(sessaoId, exercicio.id, serieParaSalvar);

          // Atualiza memória da sessão atual
          if (!itemAtual.series) itemAtual.series = [];
          const existingIdx = itemAtual.series.findIndex(s => s.numero === numSerie);
          if (existingIdx >= 0) {
            itemAtual.series[existingIdx] = serieParaSalvar;
          } else {
            itemAtual.series.push(serieParaSalvar);
          }

          // Atualiza visual e inputs com retorno claro
          linha?.classList.add('serie-concluida', 'serie-confirmada-flash');
          setTimeout(() => linha?.classList.remove('serie-confirmada-flash'), 600);
          btn.classList.add('concluido');
          btn.setAttribute('data-salvo', 'true');
          btn.setAttribute('disabled', 'disabled');
          if (inputCarga && cargaStr !== '' && inputCarga.value !== cargaStr) inputCarga.value = cargaStr;
          if (inputReps && repsStr !== '' && inputReps.value !== repsStr) inputReps.value = repsStr;
          inputCarga?.setAttribute('disabled', 'disabled');
          inputReps?.setAttribute('disabled', 'disabled');

          // Vibração háptica
          vibrarDispositivo();

          // Inicia timer de descanso
          iniciarOuAtualizarTimer(90, Date.now());

          // Avanço de foco ou destaque no próximo exercício
          if (numSerie < numSeries) {
            const proximaLinha = containerEl.querySelector(`.linha-serie[data-serie="${numSerie + 1}"]`);
            const proximoInput = proximaLinha?.querySelector('input.input-carga') || proximaLinha?.querySelector('input.input-reps') || proximaLinha?.querySelector('.btn-check');
            proximoInput?.focus();
          } else {
            const btnProximo = containerEl.querySelector('#btn-exercicio-proximo');
            if (btnProximo) {
              btnProximo.classList.add('destaque-proximo');
              btnProximo.focus();
            }
          }
        } catch (err) {
          console.error('[UI] Erro ao salvar série:', err);
        }
      });
    });
  }


  // 3. Navegação: Anterior
  containerEl.querySelector('#btn-exercicio-anterior')?.addEventListener('click', async () => {
    if (exercicioIndex > 0) {
      const novoIndex = exercicioIndex - 1;
      await atualizarExercicioAtualIndex(sessaoId, novoIndex);
      if (onNavegar) {
        onNavegar(novoIndex);
      } else {
        await renderTelaExercicio(containerEl, {
          sessaoId,
          exercicioIndex: novoIndex,
          onVoltarHome,
          onNavegar
        });
      }
    }
  });

  // 4. Navegação: Próximo ou Concluir Treino
  containerEl.querySelector('#btn-exercicio-proximo')?.addEventListener('click', async () => {
    if (exercicioIndex < totalExercicios - 1) {
      const novoIndex = exercicioIndex + 1;
      await atualizarExercicioAtualIndex(sessaoId, novoIndex);
      if (onNavegar) {
        onNavegar(novoIndex);
      } else {
        await renderTelaExercicio(containerEl, {
          sessaoId,
          exercicioIndex: novoIndex,
          onVoltarHome,
          onNavegar
        });
      }
    } else {
      // Concluir Treino no último exercício
      abrirModalConclusao();
    }
  });

  // 5. Gaveta / Sheet de Exercícios
  const sheetEl = containerEl.querySelector('#sheet-exercicios');
  const sheetOverlayEl = containerEl.querySelector('#sheet-overlay');

  const ligarEventosItensSheet = () => {
    const sheetItens = containerEl.querySelectorAll('.sheet-item');
    sheetItens.forEach(item => {
      item.addEventListener('click', async () => {
        const idxAlvo = parseInt(item.getAttribute('data-exercicio-index'), 10);
        fecharGaveta();
        if (idxAlvo !== exercicioIndex) {
          await atualizarExercicioAtualIndex(sessaoId, idxAlvo);
          if (onNavegar) {
            onNavegar(idxAlvo);
          } else {
            await renderTelaExercicio(containerEl, {
              sessaoId,
              exercicioIndex: idxAlvo,
              onVoltarHome,
              onNavegar
            });
          }
        }
      });
    });
  };

  const abrirGaveta = async () => {
    if (sheetEl && sheetOverlayEl) {
      // Recarrega sessão atualizada do banco para refletir as séries confirmadas
      const sessaoMaisRecente = await getSessao(sessaoId);
      const listaAtualizada = calcularStatusExercicios(sessaoMaisRecente?.itens || [], exerciciosMap);
      const sheetListaEl = sheetEl.querySelector('#sheet-lista');
      if (sheetListaEl) {
        sheetListaEl.innerHTML = listaAtualizada.map((st, idx) => `
          <div
            class="sheet-item ${idx === exercicioIndex ? 'item-atual' : ''}"
            data-exercicio-index="${idx}"
            role="button"
            tabindex="0"
          >
            <span class="sheet-item-bolinha bolinha-${st.status}" title="${st.status}"></span>
            <div class="sheet-item-info">
              <span class="sheet-item-nome">${idx + 1}. ${st.nome}</span>
              <span class="sheet-item-detalhe">${st.seriesFeitas}/${st.totalSeries} séries confirmadas</span>
            </div>
            ${idx === exercicioIndex ? '<span class="badge-atual">Atual</span>' : ''}
          </div>
        `).join('');

        ligarEventosItensSheet();
      }
      sheetEl.style.display = 'flex';
      sheetOverlayEl.style.display = 'block';
    }
  };

  const fecharGaveta = () => {
    if (sheetEl && sheetOverlayEl) {
      sheetEl.style.display = 'none';
      sheetOverlayEl.style.display = 'none';
    }
  };

  containerEl.querySelector('#btn-abrir-gaveta')?.addEventListener('click', abrirGaveta);
  containerEl.querySelector('#btn-fechar-gaveta')?.addEventListener('click', fecharGaveta);
  sheetOverlayEl?.addEventListener('click', fecharGaveta);

  ligarEventosItensSheet();

  // 6. Modal de Conclusão de Treino
  async function abrirModalConclusao() {
    const sessaoAtual = await getSessao(sessaoId);
    const resumo = calcularResumoSessao(sessaoAtual);

    const modalContainer = containerEl.querySelector('#modal-concluir-container');
    if (!modalContainer) return;

    modalContainer.innerHTML = `
      <div class="modal-overlay" id="modal-concluir-overlay"></div>
      <div class="modal-card" id="modal-concluir-card" role="dialog" aria-modal="true" aria-labelledby="modal-concluir-titulo">
        <h2 id="modal-concluir-titulo" class="modal-titulo">Finalizar Treino</h2>
        <p class="modal-resumo" id="modal-resumo-texto">${resumo.resumoCurto}</p>
        <div class="modal-campo-obs">
          <label for="input-obs-conclusao">Observações (opcional):</label>
          <textarea id="input-obs-conclusao" placeholder="Ex.: Cargas boas, sem dor ou incômodo..." rows="2"></textarea>
        </div>
        <div class="modal-botoes">
          <button type="button" class="btn-modal-cancelar" id="btn-cancelar-conclusao">Voltar</button>
          <button type="button" class="btn-modal-confirmar" id="btn-confirmar-conclusao">Finalizar Treino ✓</button>
        </div>
      </div>
    `;

    const fecharModal = () => {
      modalContainer.innerHTML = '';
    };

    modalContainer.querySelector('#modal-concluir-overlay')?.addEventListener('click', fecharModal);
    modalContainer.querySelector('#btn-cancelar-conclusao')?.addEventListener('click', fecharModal);

    modalContainer.querySelector('#btn-confirmar-conclusao')?.addEventListener('click', async () => {
      const obs = modalContainer.querySelector('#input-obs-conclusao')?.value?.trim() || '';
      await concluirSessao(sessaoId, { observacao: obs });
      fecharModal();
      onVoltarHome?.(resumo.resumoCurto);
    });
  }

  // 7. Ergonomia iOS: Prevenção de sobreposição de teclado e ajuste de scroll
  const handleScrollIntoView = () => {
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.classList?.contains('input-serie') || activeEl.tagName === 'INPUT')) {
      const linha = activeEl.closest('.linha-serie') || activeEl;
      linha.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  if (typeof window !== 'undefined' && window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleScrollIntoView);
  }

  const inputsSeries = containerEl.querySelectorAll('.input-serie');
  inputsSeries.forEach(input => {
    input.addEventListener('focus', () => {
      setTimeout(handleScrollIntoView, 250);
    });
  });
}
