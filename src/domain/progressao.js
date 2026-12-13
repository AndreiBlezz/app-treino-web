/**
 * Motor Puro de Regra de Dupla Progressão (v1)
 * 
 * Regras:
 * 1. Histórico por equipamento: cálculo sobre o último treino do mesmo equipamento.
 * 2. Equipamento sem histórico: exibe texto de referência e retorna campos vazios (sem sugestão).
 * 3. Carga única em unilaterais: idêntica para lado D e E.
 * 4. Lado D dita a regra nos unilaterais: progressão depende exclusivamente de D.
 * 5. Condição para subir carga: TODAS as séries completadas >= repsMax e NENHUMA falha (reps sobrando > 0 ou vazio).
 * 6. Condição para manter carga: qualquer série < repsMax ou falha (reps sobrando === 0 ou até a falha / foiAFalha === true).
 *    Meta de cada série = min(reps da série anterior + 1, repsMax) com piso em repsMin.
 * 7. Salto grande de carga: se incrementoKg >= 5, indica chip alternativo.
 * 8. Cargas heterogêneas: considera exclusivamente séries na maior carga do treino anterior.
 */

export function calcularProgressao(exercicio, sessaoAnterior, varianteOuOptions = {}, referenciaParam = null) {
  const options = typeof varianteOuOptions === 'string'
    ? { variante: varianteOuOptions }
    : (varianteOuOptions || {});

  const referencia = referenciaParam || options.referencia || exercicio?.referencia || exercicio?.refOriginal;
  const varianteAtual = options.variante || sessaoAnterior?.variante || exercicio?.variantes?.[0];

  const seriesRaw = Array.isArray(sessaoAnterior)
    ? sessaoAnterior
    : (sessaoAnterior?.series || []);

  // Equipamento sem histórico ou treino vazio
  if (!sessaoAnterior || seriesRaw.length === 0) {
    let refTexto = null;
    let refOriginalVal = null;
    if (referencia) {
      if (typeof referencia === 'string') {
        refOriginalVal = referencia;
        if (referencia.startsWith('Base:')) {
          refTexto = referencia;
        } else if (referencia.startsWith('Ref.')) {
          refTexto = referencia.replace(/^Ref\.\s*/, 'Base: ');
        } else {
          refTexto = `Base: ${referencia}`;
        }
      } else if (typeof referencia === 'object') {
        refOriginalVal = `${referencia.cargaKg}kg x ${referencia.reps}`;
        const nomeVar = referencia.variante || 'Halteres';
        refTexto = `Base: ${nomeVar}: ${refOriginalVal}`;
      }
    }
    return {
      semHistorico: true,
      refOriginal: refOriginalVal,
      textoReferencia: refTexto ? `Sem histórico neste equipamento (${refTexto})` : 'Sem histórico neste equipamento',
      subirCarga: false,
      cargaSugerida: null,
      series: []
    };
  }

  const numSeriesPlanejadas = exercicio.numSeries || 3;
  const isUnilateral = !!exercicio.unilateral;
  const tipo = exercicio.tipo || exercicio.tipoExercicio || 'carga_reps';

  // 1. Tipo Tempo (isométrico em segundos: ex. Wall Sit, Prancha, Plate Pinch)
  if (tipo === 'tempo') {
    const minFaixa = exercicio.tempoMin ?? exercicio.repsMin ?? 30;
    const maxFaixa = exercicio.tempoMax ?? exercicio.repsMax ?? 45;
    const incremento = exercicio.incremento ?? exercicio.incrementoKg ?? 5;

    const seriesParaAvaliar = isUnilateral ? seriesRaw.filter(s => s.lado === 'D') : seriesRaw;
    const teveFalha = seriesParaAvaliar.some(s => s.foiAFalha === true || s.rir === 0);
    const todasNoMax = seriesParaAvaliar.length >= numSeriesPlanejadas &&
      seriesParaAvaliar.every(s => (s.tempoSeg ?? s.reps ?? 0) >= maxFaixa);

    const progredir = todasNoMax && !teveFalha;

    if (progredir) {
      const novoTempo = maxFaixa + incremento;
      const seriesMeta = [];
      for (let i = 1; i <= numSeriesPlanejadas; i++) {
        if (isUnilateral) {
          seriesMeta.push({ numero: i, lado: 'D', tempoSeg: novoTempo, reps: novoTempo });
          seriesMeta.push({ numero: i, lado: 'E', tempoSeg: novoTempo, reps: novoTempo });
        } else {
          seriesMeta.push({ numero: i, tempoSeg: novoTempo, reps: novoTempo });
        }
      }
      return {
        semHistorico: false,
        subirCarga: false,
        subirTempo: true,
        progredir: true,
        tempoSugerido: novoTempo,
        textoSugestao: `Subir tempo: ${novoTempo}seg (meta: ${novoTempo} seg)`,
        series: seriesMeta
      };
    } else {
      // senão manter e +1 unidade
      const seriesMeta = [];
      if (isUnilateral) {
        const seriesD = seriesRaw.filter(s => s.lado === 'D');
        const seriesE = seriesRaw.filter(s => s.lado === 'E');
        for (let i = 0; i < seriesD.length; i++) {
          const sD = seriesD[i];
          const sE = seriesE[i];
          const valD = sD.tempoSeg ?? sD.reps ?? minFaixa;
          const valE = sE ? (sE.tempoSeg ?? sE.reps ?? minFaixa) : valD;
          const metaD = Math.max(minFaixa, Math.min(valD + 1, maxFaixa));
          const metaE = Math.max(minFaixa, Math.min(valE + 1, maxFaixa));
          seriesMeta.push({ numero: sD.numero || (i + 1), lado: 'D', tempoSeg: metaD, reps: metaD });
          seriesMeta.push({ numero: sD.numero || (i + 1), lado: 'E', tempoSeg: metaE, reps: metaE });
        }
      } else {
        for (let i = 0; i < seriesParaAvaliar.length; i++) {
          const s = seriesParaAvaliar[i];
          const val = s.tempoSeg ?? s.reps ?? minFaixa;
          const metaTempo = Math.max(minFaixa, Math.min(val + 1, maxFaixa));
          seriesMeta.push({ numero: s.numero || (i + 1), tempoSeg: metaTempo, reps: metaTempo });
        }
        if (seriesMeta.length < numSeriesPlanejadas) {
          for (let i = seriesMeta.length + 1; i <= numSeriesPlanejadas; i++) {
            seriesMeta.push({ numero: i, tempoSeg: minFaixa, reps: minFaixa });
          }
        }
      }
      return {
        semHistorico: false,
        subirCarga: false,
        subirTempo: false,
        progredir: false,
        tempoSugerido: maxFaixa,
        textoSugestao: 'Manter tempo (buscar +1 seg)',
        series: seriesMeta
      };
    }
  }

  // 2. Tipo Distância (metros + carga opcional: ex. Farm Walk)
  if (tipo === 'distancia') {
    const minFaixa = exercicio.distanciaMin ?? exercicio.repsMin ?? 20;
    const maxFaixa = exercicio.distanciaMax ?? exercicio.repsMax ?? 30;
    const incremento = exercicio.incremento ?? exercicio.incrementoKg ?? 5;

    const seriesParaAvaliar = isUnilateral ? seriesRaw.filter(s => s.lado === 'D') : seriesRaw;
    const cargas = seriesParaAvaliar.map(s => s.cargaKg).filter(c => typeof c === 'number');
    const maiorCarga = cargas.length > 0 ? Math.max(...cargas) : null;
    const seriesMaiorCarga = maiorCarga !== null
      ? seriesParaAvaliar.filter(s => s.cargaKg === maiorCarga)
      : seriesParaAvaliar;

    const teveFalha = seriesMaiorCarga.some(s => s.foiAFalha === true || s.rir === 0);
    const todasNoMax = seriesMaiorCarga.length >= numSeriesPlanejadas &&
      seriesMaiorCarga.every(s => (s.distanciaM ?? s.reps ?? 0) >= maxFaixa);

    const progredir = todasNoMax && !teveFalha;

    if (progredir) {
      const novaDist = maxFaixa + incremento;
      const seriesMeta = [];
      for (let i = 1; i <= numSeriesPlanejadas; i++) {
        const item = { numero: i, distanciaM: novaDist, reps: novaDist };
        if (maiorCarga !== null) item.cargaKg = maiorCarga;
        if (isUnilateral) {
          seriesMeta.push({ ...item, lado: 'D' });
          seriesMeta.push({ ...item, lado: 'E' });
        } else {
          seriesMeta.push(item);
        }
      }
      return {
        semHistorico: false,
        subirCarga: false,
        subirDistancia: true,
        progredir: true,
        distanciaSugerida: novaDist,
        cargaSugerida: maiorCarga,
        textoSugestao: `Subir distância: ${novaDist}m (meta: ${novaDist} m)`,
        series: seriesMeta
      };
    } else {
      // senão manter e +1 unidade
      const seriesMeta = [];
      for (let i = 0; i < seriesMaiorCarga.length; i++) {
        const s = seriesMaiorCarga[i];
        const val = s.distanciaM ?? s.reps ?? minFaixa;
        const metaDist = Math.max(minFaixa, Math.min(val + 1, maxFaixa));
        const item = { numero: s.numero || (i + 1), distanciaM: metaDist, reps: metaDist };
        if (s.cargaKg !== undefined || maiorCarga !== null) item.cargaKg = s.cargaKg ?? maiorCarga;
        seriesMeta.push(item);
      }
      if (seriesMeta.length < numSeriesPlanejadas) {
        for (let i = seriesMeta.length + 1; i <= numSeriesPlanejadas; i++) {
          const item = { numero: i, distanciaM: minFaixa, reps: minFaixa };
          if (maiorCarga !== null) item.cargaKg = maiorCarga;
          seriesMeta.push(item);
        }
      }
      return {
        semHistorico: false,
        subirCarga: false,
        subirDistancia: false,
        progredir: false,
        distanciaSugerida: maxFaixa,
        cargaSugerida: maiorCarga,
        textoSugestao: 'Manter distância (buscar +1 m)',
        series: seriesMeta
      };
    }
  }

  // 3. Tipo Elástico (séries e repetições sem carga em kg)
  if (tipo === 'elastico') {
    const repsMin = exercicio.repsMin ?? 12;
    const repsMax = exercicio.repsMax ?? 15;
    const seriesParaAvaliar = isUnilateral ? seriesRaw.filter(s => s.lado === 'D') : seriesRaw;
    const teveFalha = seriesParaAvaliar.some(s => s.foiAFalha === true || s.rir === 0);
    const todasNoMax = seriesParaAvaliar.length >= numSeriesPlanejadas &&
      seriesParaAvaliar.every(s => s.reps >= repsMax);

    const progredir = todasNoMax && !teveFalha;

    if (progredir) {
      const seriesMeta = [];
      for (let i = 1; i <= numSeriesPlanejadas; i++) {
        if (isUnilateral) {
          seriesMeta.push({ numero: i, lado: 'D', reps: repsMax });
          seriesMeta.push({ numero: i, lado: 'E', reps: repsMax });
        } else {
          seriesMeta.push({ numero: i, reps: repsMax });
        }
      }
      return {
        semHistorico: false,
        subirCarga: false,
        progredir: true,
        cargaSugerida: null,
        repsSugeridas: repsMax,
        textoSugestao: `Meta atingida: consolidar ${repsMax} reps`,
        series: seriesMeta
      };
    } else {
      const seriesMeta = [];
      if (isUnilateral) {
        const seriesD = seriesRaw.filter(s => s.lado === 'D');
        const seriesE = seriesRaw.filter(s => s.lado === 'E');
        for (let i = 0; i < seriesD.length; i++) {
          const sD = seriesD[i];
          const sE = seriesE[i];
          const repsMetaD = Math.max(repsMin, Math.min(sD.reps + 1, repsMax));
          const repsMetaE = sE ? Math.max(repsMin, Math.min(sE.reps + 1, repsMax)) : repsMetaD;
          seriesMeta.push({ numero: sD.numero || (i + 1), lado: 'D', reps: repsMetaD });
          seriesMeta.push({ numero: sD.numero || (i + 1), lado: 'E', reps: repsMetaE });
        }
      } else {
        for (let i = 0; i < seriesParaAvaliar.length; i++) {
          const s = seriesParaAvaliar[i];
          const repsMeta = Math.max(repsMin, Math.min(s.reps + 1, repsMax));
          seriesMeta.push({ numero: s.numero || (i + 1), reps: repsMeta });
        }
        if (seriesMeta.length < numSeriesPlanejadas) {
          for (let i = seriesParaAvaliar.length + 1; i <= numSeriesPlanejadas; i++) {
            seriesMeta.push({ numero: i, reps: repsMin });
          }
        }
      }
      return {
        semHistorico: false,
        subirCarga: false,
        progredir: false,
        cargaSugerida: null,
        textoSugestao: `Buscar +1 rep (meta: ${repsMax} reps)`,
        series: seriesMeta
      };
    }
  }

  // 4. Tipo Carga e Repetições (padrão)
  const incremento = exercicio.incrementoKg ?? 2;
  const repsMin = exercicio.repsMin ?? 8;
  const repsMax = exercicio.repsMax ?? 10;

  // Em unilaterais, o lado D dita a regra de progressão
  const seriesParaAvaliar = isUnilateral
    ? seriesRaw.filter(s => s.lado === 'D')
    : seriesRaw;

  // Cargas heterogêneas: considera apenas séries com a MAIOR carga
  const cargas = seriesParaAvaliar.map(s => s.cargaKg).filter(c => typeof c === 'number');
  const maiorCarga = cargas.length > 0 ? Math.max(...cargas) : 0;
  const seriesMaiorCarga = seriesParaAvaliar.filter(s => s.cargaKg === maiorCarga);

  // Verificação de falha e cumprimento de reps
  const teveFalha = seriesMaiorCarga.some(s => s.foiAFalha === true || s.rir === 0);
  const todasNoMax = seriesMaiorCarga.length >= numSeriesPlanejadas &&
    seriesMaiorCarga.every(s => s.reps >= repsMax);

  const subirCarga = todasNoMax && !teveFalha;
  const saltoGrande = subirCarga && incremento >= 5;

  if (subirCarga) {
    const novaCarga = Math.round((maiorCarga + incremento) * 100) / 100;
    const seriesMeta = [];

    for (let i = 1; i <= numSeriesPlanejadas; i++) {
      if (isUnilateral) {
        seriesMeta.push({ numero: i, lado: 'D', cargaKg: novaCarga, reps: repsMin });
        seriesMeta.push({ numero: i, lado: 'E', cargaKg: novaCarga, reps: repsMin });
      } else {
        seriesMeta.push({ numero: i, cargaKg: novaCarga, reps: repsMin });
      }
    }

    return {
      semHistorico: false,
      subirCarga: true,
      progredir: true,
      saltoGrande,
      cargaSugerida: novaCarga,
      series: seriesMeta,
      ...(saltoGrande ? {
        alternativaManter: {
          cargaKg: maiorCarga,
          reps: repsMax + 1,
          texto: 'Ou manter carga e buscar +1 rep'
        }
      } : {})
    };
  } else {
    // Manter carga
    const novaCarga = maiorCarga;
    const seriesMeta = [];

    if (isUnilateral) {
      const seriesE = seriesRaw.filter(s => s.lado === 'E' && s.cargaKg === maiorCarga);
      for (let i = 0; i < seriesMaiorCarga.length; i++) {
        const sD = seriesMaiorCarga[i];
        const sE = seriesE[i];
        const repsMetaD = Math.max(repsMin, Math.min(sD.reps + 1, repsMax));
        const repsMetaE = sE ? Math.max(repsMin, Math.min(sE.reps + 1, repsMax)) : repsMetaD;
        seriesMeta.push({ numero: sD.numero || (i + 1), lado: 'D', cargaKg: novaCarga, reps: repsMetaD });
        seriesMeta.push({ numero: sD.numero || (i + 1), lado: 'E', cargaKg: novaCarga, reps: repsMetaE });
      }
    } else {
      for (let i = 0; i < seriesMaiorCarga.length; i++) {
        const s = seriesMaiorCarga[i];
        const repsMeta = Math.max(repsMin, Math.min(s.reps + 1, repsMax));
        seriesMeta.push({ numero: s.numero || (i + 1), cargaKg: novaCarga, reps: repsMeta });
      }
      // Se faltaram séries para completar o planejado (sessão incompleta)
      if (seriesMaiorCarga.length < numSeriesPlanejadas && seriesParaAvaliar.length === seriesMaiorCarga.length) {
        for (let i = seriesMaiorCarga.length + 1; i <= numSeriesPlanejadas; i++) {
          seriesMeta.push({ numero: i, cargaKg: novaCarga, reps: repsMin });
        }
      }
    }

    return {
      semHistorico: false,
      subirCarga: false,
      progredir: false,
      saltoGrande: false,
      cargaSugerida: novaCarga,
      series: seriesMeta
    };
  }
}
