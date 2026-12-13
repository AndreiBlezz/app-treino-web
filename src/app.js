import {
  initDB,
  getTreinos,
  getTreino,
  getExercicios,
  getExercicio,
  getUltimaSessaoConcluida,
  getMetadata,
  iniciarSessao,
  getSessao,
  cancelarSessao
} from './db.js';
import { renderTelaExercicio } from './ui/exercicio.js';
import { salvarCopia, restaurarCopia } from './backup.js';

// Registrar Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => console.log('[SW] Registrado com sucesso:', reg.scope))
      .catch((err) => console.warn('[SW] Falha no registro:', err));
  });
}

const appEl = document.getElementById('app');

function formatarDataAtual() {
  const agora = new Date();
  return agora.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
}

function calcularDiferencaDias(dataIso) {
  if (!dataIso) return 0;
  const data = new Date(dataIso);
  const agora = new Date();
  const diffMs = Math.abs(agora - data);
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

async function renderHome(feedback = null) {
  const [treinos, exercicios, ultimaSessao, ultimoBackupEm, sessaoEmAndamentoId] = await Promise.all([
    getTreinos(),
    getExercicios(),
    getUltimaSessaoConcluida(),
    getMetadata('ultimoBackupEm'),
    getMetadata('sessaoEmAndamentoId')
  ]);

  let sessaoEmAndamento = null;
  if (sessaoEmAndamentoId) {
    const s = await getSessao(sessaoEmAndamentoId);
    if (s && !s.concluida) {
      sessaoEmAndamento = s;
    }
  }

  const exMap = new Map(exercicios.map(e => [e.id, e]));

  // Status do último treino
  let ultimoTreinoTexto = 'Nenhum treino realizado ainda';
  if (ultimaSessao) {
    const tr = treinos.find(t => t.id === ultimaSessao.treinoId);
    const dias = calcularDiferencaDias(ultimaSessao.dataInicio);
    const diasTexto = dias === 0 ? 'hoje' : (dias === 1 ? 'ontem' : `há ${dias} dias`);
    ultimoTreinoTexto = `Último: ${tr ? tr.nome.split('—')[0].trim() : 'Treino'} — ${diasTexto}`;
  }

  // Alerta de backup (> 7 dias)
  const diasSemBackup = ultimoBackupEm ? calcularDiferencaDias(ultimoBackupEm) : null;
  const showBackupAlert = !!ultimaSessao && (diasSemBackup === null || diasSemBackup > 7);
  const textoAlerta = diasSemBackup === null ? 'Nenhuma cópia salva ainda' : `Última cópia há ${diasSemBackup} dias`;

  let html = `
    <header>
      <span class="date-badge">${formatarDataAtual()}</span>
      <h1>Treino de hoje</h1>
      <p class="last-workout-status">${ultimoTreinoTexto}</p>
    </header>
  `;

  if (feedback) {
    html += `
      <div class="banner-confirmacao-conclusao" id="banner-confirmacao-conclusao">
        <div class="banner-confirmacao-header">
          <span class="icone-sucesso">✓</span>
          <strong>Treino Finalizado!</strong>
        </div>
        <p class="banner-confirmacao-texto">${feedback.texto}</p>
      </div>
    `;
  }

  if (showBackupAlert) {
    html += `
      <div class="backup-alert" id="backup-banner">
        <span>${textoAlerta} — toque para salvar</span>
      </div>
    `;
  }

  // Card destacado de treino em andamento
  if (sessaoEmAndamento) {
    const trAtivo = treinos.find(t => t.id === sessaoEmAndamento.treinoId);
    const trNome = trAtivo ? trAtivo.nome : 'Treino';
    html += `
      <div class="card-sessao-ativa" id="card-sessao-ativa">
        <div class="sessao-ativa-conteudo">
          <span class="badge-em-andamento">Treino em andamento</span>
          <span class="sessao-ativa-titulo">${trNome}</span>
        </div>
        <div class="sessao-ativa-botoes">
          <button class="btn-retomar" id="btn-retomar-sessao" type="button">Retomar</button>
          <button class="btn-cancelar" id="btn-cancelar-sessao" type="button">Cancelar</button>
        </div>
      </div>
    `;
  }

  html += `<div class="workouts-container" id="workouts-list">`;

  for (const treino of treinos) {
    const nomesEx = (treino.exercicioIds || [])
      .map(id => exMap.get(id)?.nome)
      .filter(Boolean)
      .join(', ');

    html += `
      <div class="workout-card" data-treino-id="${treino.id}">
        <div class="workout-card-header">
          <span class="workout-title">${treino.nome}</span>
          <button class="workout-start-btn" data-start-id="${treino.id}">Iniciar</button>
        </div>
        <p class="workout-exercises-preview">${nomesEx || 'Sem exercícios'}</p>
      </div>
    `;
  }

  html += `
    </div>
    <footer>
      <button class="footer-link" id="btn-salvar-copia" type="button">Salvar cópia</button>
      <button class="footer-link" id="btn-restaurar-copia" type="button">Restaurar cópia</button>
      <input type="file" id="input-restaurar" accept=".json,application/json" hidden>
    </footer>
  `;

  appEl.innerHTML = html;

  const salvar = async () => {
    try {
      if (await salvarCopia()) await renderHome();
    } catch (err) {
      window.alert(`Não foi possível salvar a cópia: ${err.message}`);
    }
  };
  appEl.querySelector('#backup-banner')?.addEventListener('click', salvar);
  appEl.querySelector('#btn-salvar-copia').addEventListener('click', salvar);

  const inputRestaurar = appEl.querySelector('#input-restaurar');
  appEl.querySelector('#btn-restaurar-copia').addEventListener('click', () => inputRestaurar.click());
  inputRestaurar.addEventListener('change', async () => {
    const arquivo = inputRestaurar.files[0];
    if (!arquivo) return;
    if (!window.confirm('Restaurar substitui todos os dados deste aparelho pelos da cópia. Continuar?')) return;
    try {
      const total = await restaurarCopia(await arquivo.text());
      window.alert(`Cópia restaurada: ${total} treino(s) no histórico.`);
      window.location.reload();
    } catch (err) {
      window.alert(`Não foi possível restaurar: ${err.message}`);
    }
  });

  // Listeners de retomada e cancelamento de sessão ativa
  if (sessaoEmAndamento) {
    appEl.querySelector('#btn-retomar-sessao')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await renderTelaExercicio(appEl, {
        sessaoId: sessaoEmAndamento.id,
        exercicioIndex: sessaoEmAndamento.exercicioAtualIndex || 0,
        onVoltarHome: (resumoInfo) => renderHome(resumoInfo ? { tipo: 'conclusao', texto: resumoInfo } : null)
      });
    });

    appEl.querySelector('#btn-cancelar-sessao')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const confirma = window.confirm('Deseja cancelar o treino em andamento? O progresso não salvo será descartado.');
      if (confirma) {
        await cancelarSessao(sessaoEmAndamento.id);
        await renderHome();
      }
    });
  }

  // Event listeners para iniciar treino
  const cards = appEl.querySelectorAll('.workout-card');
  cards.forEach(card => {
    card.addEventListener('click', async (e) => {
      const treinoId = card.getAttribute('data-treino-id');
      await handleIniciarTreino(treinoId);
    });
  });
}

async function handleIniciarTreino(treinoId) {
  const sessaoAtivaId = await getMetadata('sessaoEmAndamentoId');
  if (sessaoAtivaId) {
    const sessaoAtiva = await getSessao(sessaoAtivaId);
    if (sessaoAtiva && !sessaoAtiva.concluida) {
      const confirma = window.confirm('Existe um treino em andamento. Deseja cancelar o treino atual e iniciar este novo?');
      if (!confirma) {
        return;
      }
      await cancelarSessao(sessaoAtivaId);
    }
  }

  try {
    const sessao = await iniciarSessao(treinoId);
    await renderTelaExercicio(appEl, {
      sessaoId: sessao.id,
      exercicioIndex: 0,
      onVoltarHome: (resumoInfo) => renderHome(resumoInfo ? { tipo: 'conclusao', texto: resumoInfo } : null)
    });
  } catch (err) {
    console.error('[App] Erro ao iniciar sessão:', err);
  }
}

// Inicialização da aplicação
export async function initApp() {
  await initDB();
  const sessaoAtivaId = await getMetadata('sessaoEmAndamentoId');
  if (sessaoAtivaId) {
    const sessaoAtiva = await getSessao(sessaoAtivaId);
    if (sessaoAtiva && !sessaoAtiva.concluida) {
      const idx = sessaoAtiva.exercicioAtualIndex || 0;
      await renderTelaExercicio(appEl, {
        sessaoId: sessaoAtivaId,
        exercicioIndex: idx,
        onVoltarHome: (resumoInfo) => renderHome(resumoInfo ? { tipo: 'conclusao', texto: resumoInfo } : null)
      });
      return;
    }
  }
  await renderHome();
}

// Executar inicialização quando o DOM estiver pronto
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}
