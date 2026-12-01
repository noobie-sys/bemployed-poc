import * as BaileysAll from '@whiskeysockets/baileys';
console.log('Named exports:', Object.keys(BaileysAll).filter(k => !k.startsWith('_')).slice(0, 20));
console.log('useMultiFileAuthState:', typeof BaileysAll.useMultiFileAuthState);
console.log('DisconnectReason:', BaileysAll.DisconnectReason);
