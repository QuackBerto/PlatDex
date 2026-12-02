import { API_URL } from './config.js';

export async function callApi(action, args = []) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, args })
  });
  if (!response.ok) {
    throw new Error('Error HTTP ' + response.status);
  }
  const res = await response.json();
  if (!res || !res.ok) {
    throw new Error((res && res.error) ? res.error : 'Error en el servidor de Apps Script');
  }
  return res.data;
}
