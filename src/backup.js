// Cópia de segurança: todo o banco em um JSON. Restaurar substitui tudo.
import { openDB, setMetadata } from './db.js';

const STORES = ['exercicios', 'treinos', 'sessoes', 'metadata'];

export async function gerarCopia() {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readonly');
  const dados = await Promise.all(STORES.map(nome => new Promise((resolve, reject) => {
    const req = tx.objectStore(nome).getAll();
    req.onsuccess = () => resolve([nome, req.result]);
    req.onerror = () => reject(req.error);
  })));
  return { app: 'treino', formato: 1, geradaEm: new Date().toISOString(), ...Object.fromEntries(dados) };
}

/** Retorna false se a pessoa fechou a folha de compartilhar sem salvar. */
export async function salvarCopia() {
  const copia = await gerarCopia();
  const nome = `treino-${copia.geradaEm.slice(0, 10)}.json`;
  const arquivo = new File([JSON.stringify(copia)], nome, { type: 'application/json' });

  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
    } catch (err) {
      if (err.name === 'AbortError') return false;
      throw err;
    }
  } else {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(arquivo);
    link.download = nome;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  await setMetadata('ultimoBackupEm', copia.geradaEm);
  return true;
}

export async function restaurarCopia(texto) {
  const copia = JSON.parse(texto);
  if (copia?.app !== 'treino' || !STORES.every(nome => Array.isArray(copia[nome]))) {
    throw new Error('Este arquivo não é uma cópia do app de treino.');
  }

  const db = await openDB();
  // Transação única: se um registro falhar, nada é apagado
  const tx = db.transaction(STORES, 'readwrite');
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(copia.sessoes.length);
    tx.onabort = () => reject(tx.error || new Error('Restauração cancelada.'));
    try {
      for (const nome of STORES) {
        const store = tx.objectStore(nome);
        store.clear();
        copia[nome].forEach(registro => store.put(registro));
      }
    } catch (err) {
      tx.abort();
      reject(err);
    }
  });
}
