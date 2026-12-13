/**
 * Gerenciamento de IndexedDB para treino-app (v1)
 * Banco: treino_app_db
 * Versão: 1
 */

const DB_NAME = 'treino_app_db';
const DB_VERSION = 1;

let dbInstance = null;

export async function requestPersistentStorage() {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      const isPersisted = await navigator.storage.persist();
      console.log(`[Storage] Persistência concedida: ${isPersisted}`);
      return isPersisted;
    } catch (err) {
      console.warn('[Storage] Erro ao solicitar persistência:', err);
    }
  }
  return false;
}

export function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('exercicios')) {
        db.createObjectStore('exercicios', { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains('treinos')) {
        db.createObjectStore('treinos', { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains('sessoes')) {
        const sessaoStore = db.createObjectStore('sessoes', { keyPath: 'id' });
        sessaoStore.createIndex('treinoId', 'treinoId', { unique: false });
        sessaoStore.createIndex('dataInicio', 'dataInicio', { unique: false });
      }

      if (!db.objectStoreNames.contains('metadata')) {
        db.createObjectStore('metadata', { keyPath: 'key' });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject(event.target.error);
    };
  });
}

export async function initDB() {
  await requestPersistentStorage();
  const db = await openDB();

  // Aplica o seed na primeira vez e quando os treinos mudam de versão
  const seeded = await getMetadata('seeded');
  const versaoAtual = (await getMetadata('seedVersion')) ?? 1;
  try {
    const response = await fetch('./seed.json');
    if (response.ok) {
      const data = await response.json();
      if (!seeded || (data.versao ?? 1) > versaoAtual) {
        await popularSeed(data);
      }
    }
  } catch (err) {
    console.warn('[DB] Não foi possível carregar seed.json via fetch:', err);
  }

  return db;
}

export async function popularSeed(data) {
  const db = await openDB();
  const tx = db.transaction(['exercicios', 'treinos', 'metadata'], 'readwrite');

  const exStore = tx.objectStore('exercicios');
  const trStore = tx.objectStore('treinos');
  const metaStore = tx.objectStore('metadata');

  if (data.exercicios) {
    for (const ex of data.exercicios) {
      exStore.put(ex);
    }
  }

  if (data.treinos) {
    // Troca de split: some o treino antigo, o histórico (sessões) fica
    trStore.clear();
    for (const tr of data.treinos) {
      trStore.put(tr);
    }
  }

  metaStore.put({ key: 'schemaVersion', value: 1 });
  metaStore.put({ key: 'seeded', value: true });
  metaStore.put({ key: 'seedVersion', value: data.versao ?? 1 });

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMetadata(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('metadata', 'readonly');
    const store = tx.objectStore('metadata');
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => reject(req.error);
  });
}

export async function setMetadata(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('metadata', 'readwrite');
    const store = tx.objectStore('metadata');
    const req = store.put({ key, value });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getTreinos() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('treinos', 'readonly');
    const store = tx.objectStore('treinos');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getTreino(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('treinos', 'readonly');
    const store = tx.objectStore('treinos');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getExercicios() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('exercicios', 'readonly');
    const store = tx.objectStore('exercicios');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getExercicio(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('exercicios', 'readonly');
    const store = tx.objectStore('exercicios');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getUltimaSessaoConcluida() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readonly');
    const store = tx.objectStore('sessoes');
    const req = store.getAll();
    req.onsuccess = () => {
      const sessoes = (req.result || []).filter(s => s.concluida);
      if (sessoes.length === 0) return resolve(null);
      sessoes.sort((a, b) => new Date(b.dataInicio) - new Date(a.dataInicio));
      resolve(sessoes[0]);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function iniciarSessao(treinoId) {
  const db = await openDB();
  const treino = await getTreino(treinoId);
  const exercicios = await Promise.all((treino?.exercicioIds || []).map(id => getExercicio(id)));

  const novaSessao = {
    id: 'sessao-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
    treinoId,
    dataInicio: new Date().toISOString(),
    concluida: false,
    itens: (treino?.exercicioIds || []).map(exId => {
      const ex = exercicios.find(e => e?.id === exId);
      return {
        exercicioId: exId,
        variante: ex?.variantes?.[0] || 'Padrão',
        dor: { sentiu: false },
        series: []
      };
    })
  };

  const tx = db.transaction(['sessoes', 'metadata'], 'readwrite');
  tx.objectStore('sessoes').put(novaSessao);
  tx.objectStore('metadata').put({ key: 'sessaoEmAndamentoId', value: novaSessao.id });

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(novaSessao);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSessao(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readonly');
    const store = tx.objectStore('sessoes');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function atualizarSessao(sessao) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readwrite');
    const store = tx.objectStore('sessoes');
    const req = store.put(sessao);
    req.onsuccess = () => resolve(sessao);
    req.onerror = () => reject(req.error);
  });
}

export async function getUltimaSessaoDoExercicio(exercicioId, variante = null) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readonly');
    const store = tx.objectStore('sessoes');
    const req = store.getAll();
    req.onsuccess = () => {
      const sessoes = (req.result || []).filter(s => s.concluida);
      sessoes.sort((a, b) => new Date(b.dataInicio) - new Date(a.dataInicio));

      for (const sessao of sessoes) {
        const item = (sessao.itens || []).find(it => {
          if (it.exercicioId !== exercicioId) return false;
          if (variante && it.variante !== variante) return false;
          return it.series && it.series.length > 0;
        });

        if (item) {
          return resolve({
            dataInicio: sessao.dataInicio,
            item
          });
        }
      }

      resolve(null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function salvarSerieSessao(sessaoId, exercicioId, serie) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readwrite');
    const store = tx.objectStore('sessoes');
    const getReq = store.get(sessaoId);
    let sessaoAtualizada = null;

    getReq.onsuccess = () => {
      const sessao = getReq.result;
      if (!sessao) {
        return reject(new Error(`Sessão ${sessaoId} não encontrada`));
      }

      let item = (sessao.itens || []).find(it => it.exercicioId === exercicioId);
      if (!item) {
        item = {
          exercicioId,
          variante: 'Padrão',
          dor: { sentiu: false },
          series: []
        };
        sessao.itens.push(item);
      }

      if (!item.series) item.series = [];

      const idx = item.series.findIndex(s => {
        if (serie.lado) {
          return s.numero === serie.numero && s.lado === serie.lado;
        }
        return s.numero === serie.numero && !s.lado;
      });
      if (idx >= 0) {
        item.series[idx] = { ...item.series[idx], ...serie };
      } else {
        item.series.push(serie);
      }

      item.series.sort((a, b) => {
        if (a.numero !== b.numero) return a.numero - b.numero;
        if (a.lado === 'D' && b.lado === 'E') return -1;
        if (a.lado === 'E' && b.lado === 'D') return 1;
        return 0;
      });

      sessaoAtualizada = sessao;
      store.put(sessao);
    };

    tx.oncomplete = () => resolve(sessaoAtualizada);
    tx.onerror = () => reject(tx.error);
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function atualizarExercicioAtualIndex(sessaoId, exercicioIndex) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readwrite');
    const store = tx.objectStore('sessoes');
    const getReq = store.get(sessaoId);

    getReq.onsuccess = () => {
      const sessao = getReq.result;
      if (!sessao) return resolve(null);
      sessao.exercicioAtualIndex = exercicioIndex;
      const putReq = store.put(sessao);
      putReq.onsuccess = () => resolve(sessao);
      putReq.onerror = () => reject(putReq.error);
    };

    getReq.onerror = () => reject(getReq.error);
  });
}

export async function concluirSessao(sessaoId, { observacao = '' } = {}) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sessoes', 'metadata'], 'readwrite');
    const sessaoStore = tx.objectStore('sessoes');
    const metaStore = tx.objectStore('metadata');
    const getReq = sessaoStore.get(sessaoId);

    getReq.onsuccess = () => {
      const sessao = getReq.result;
      if (!sessao) {
        return reject(new Error(`Sessão ${sessaoId} não encontrada`));
      }

      sessao.concluida = true;
      sessao.dataFim = new Date().toISOString();
      if (observacao) {
        sessao.observacao = observacao;
      }

      sessaoStore.put(sessao);
      metaStore.put({ key: 'sessaoEmAndamentoId', value: null });
    };

    tx.oncomplete = () => {
      resolve(getReq.result);
    };
    tx.onerror = () => reject(tx.error);
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function cancelarSessao(sessaoId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sessoes', 'metadata'], 'readwrite');
    const sessaoStore = tx.objectStore('sessoes');
    const metaStore = tx.objectStore('metadata');

    if (sessaoId) {
      sessaoStore.delete(sessaoId);
    }
    metaStore.put({ key: 'sessaoEmAndamentoId', value: null });

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function salvarDorExercicio(sessaoId, exercicioId, dor) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readwrite');
    const store = tx.objectStore('sessoes');
    const getReq = store.get(sessaoId);

    getReq.onsuccess = () => {
      const sessao = getReq.result;
      if (!sessao) return reject(new Error(`Sessão ${sessaoId} não encontrada`));
      let item = (sessao.itens || []).find(it => it.exercicioId === exercicioId);
      if (!item) {
        item = {
          exercicioId,
          variante: 'Padrão',
          dor: { sim: false, local: null },
          series: []
        };
        sessao.itens.push(item);
      }
      item.dor = dor;
      store.put(sessao);
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function salvarTimerDescanso(sessaoId, timerData) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessoes', 'readwrite');
    const store = tx.objectStore('sessoes');
    const getReq = store.get(sessaoId);

    getReq.onsuccess = () => {
      const sessao = getReq.result;
      if (!sessao) return resolve(null);
      sessao.timerDescanso = timerData;
      store.put(sessao);
    };

    tx.oncomplete = () => resolve(timerData);
    tx.onerror = () => reject(tx.error);
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function salvarVarianteItemSessao(sessaoId, exercicioId, variante) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sessoes', 'exercicios'], 'readwrite');
    const sessaoStore = tx.objectStore('sessoes');
    const exStore = tx.objectStore('exercicios');
    const getReq = sessaoStore.get(sessaoId);
    const getExReq = exStore.get(exercicioId);

    getReq.onsuccess = () => {
      const sessao = getReq.result;
      if (!sessao) return;
      let item = (sessao.itens || []).find(it => it.exercicioId === exercicioId);
      if (!item) {
        item = {
          exercicioId,
          variante,
          dor: { sim: false, local: null },
          series: []
        };
        sessao.itens.push(item);
      } else {
        item.variante = variante;
      }
      sessaoStore.put(sessao);
    };

    getExReq.onsuccess = () => {
      const exercicio = getExReq.result;
      if (exercicio) {
        if (!Array.isArray(exercicio.variantes)) {
          exercicio.variantes = [variante];
          exStore.put(exercicio);
        } else if (!exercicio.variantes.includes(variante)) {
          exercicio.variantes.push(variante);
          exStore.put(exercicio);
        }
      }
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    getReq.onerror = () => reject(getReq.error);
  });
}



