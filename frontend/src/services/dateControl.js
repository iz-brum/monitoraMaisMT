// src/services/dateControl.js

let currentDate = new Date();
let mode = 'ontem'; // 'fixa' | 'ontem' | 'hoje'

// Timezone usado para determinação da "data do dia" nas requisições
const TIMEZONE = 'America/Sao_Paulo';

/**
 * Define a estratégia de data para requisições.
 * 
 * @param {'fixa'|'ontem'|'hoje'} novoModo - Modo de uso da data
 * @param {string|Date} [dataFixa] - Opcional, usado apenas se modo === 'fixa'
 */
export function setRequestDate(novoModo = 'ontem', dataFixa = null) {
  mode = novoModo;

  if (mode === 'fixa' && dataFixa) {
    currentDate = typeof dataFixa === 'string'
      ? new Date(dataFixa)
      : new Date(dataFixa);
  } else {
    currentDate = new Date(); // Atualiza para hoje no caso de 'hoje' ou 'ontem'
  }
}

/**
 * Retorna a data usada atualmente nas requisições
 * no formato ISO (YYYY-MM-DD)
 */
export function getRequestDate() {
  // Helper: formata uma Date para YYYY-MM-DD no timezone configurado
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

  // Base: se modo for 'fixa', usamos currentDate (que já pode ter sido ajustado por setRequestDate)
  const baseDate = mode === 'fixa' ? currentDate : new Date();

  if (mode === 'ontem') {
    // Obtem a data atual no timezone (YYYY-MM-DD), converte para UTC midnight e subtrai um dia
    const tzDateStr = fmt.format(baseDate); // ex: '2025-11-16'
    const [y, m, d] = tzDateStr.split('-').map(n => parseInt(n, 10));
    const utcMidnightMs = Date.UTC(y, m - 1, d);
    const yesterdayMs = utcMidnightMs - 24 * 60 * 60 * 1000;
    return fmt.format(new Date(yesterdayMs));
  }

  if (mode === 'fixa') {
    // se currentDate foi definido com string 'YYYY-MM-DD' ou Date, formatamos no timezone
    return fmt.format(new Date(currentDate));
  }

  // modo 'hoje'
  return fmt.format(baseDate);
}

/**
 * Retorna o modo atual da data (debug ou logs)
 */
export function getRequestMode() {
  return mode;
}


// ====== Exemplos de uso ======

// 🧪 Em testes ou debug:
// setRequestDate('fixa', '2025-07-02');

// 🗓️ Produção (usar ontem):
// setRequestDate('ontem');

// ⚠️ Especial: usar hoje como exceção:
// setRequestDate('hoje');

// 🔍 Para saber o modo:
// console.log(getRequestMode()); // 'ontem' | 'fixa' | 'hoje'

// 🔁 Em qualquer ponto:
// const data = getRequestDate(); // retorna '2025-07-01' ou '2025-07-03', etc
