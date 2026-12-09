// Immediate feedback for one preparation practice item. Typed amounts are read the way the live
// assessment reads them (parseAmount: "R 1 150,00", "1,150.00" and "1150" are the same amount).
import { parseAmount } from '../../functions/lib/battery.js';

export function formatRand(value) {
  const [whole, cents] = Math.abs(value).toFixed(2).split('.');
  return (value < 0 ? '−' : '') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + '.' + cents;
}

export function prepFeedback(item, response) {
  if (item.type === 'cell') {
    const amount = parseAmount(response);
    return { correct: amount !== null && Math.abs(amount - item.answer) < 0.005, answer: formatRand(item.answer), explanation: item.explanation };
  }
  const selected = item.type === 'single' ? (response ? [response] : []) : Array.isArray(response) ? response : [];
  return {
    correct: selected.length === item.answer.length && new Set(selected).size === selected.length && item.answer.every(value => selected.includes(value)),
    answer: item.answer.map(value => item.options.find(option => option.id === value).text).join(' and '),
    explanation: item.explanation,
  };
}
