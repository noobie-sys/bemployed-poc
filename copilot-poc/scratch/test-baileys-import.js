import baileys from '@whiskeysockets/baileys';
console.log('Baileys import type:', typeof baileys);
console.log('Baileys keys:', Object.keys(baileys).slice(0, 10));
const makeWASocket = baileys.default || baileys;
console.log('makeWASocket type:', typeof makeWASocket);
