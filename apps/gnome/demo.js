// Isi karangan untuk melihat tampilan: ./veno --demo
import {FakeKeyring} from './keys.js';
import {Store} from './store.js';

export function demoStore() {
    const s = new Store();
    s.add('Laptop kerja memakai Fedora', 'lain');
    s.add('Biasanya mulai bekerja pukul sembilan pagi', 'kebiasaan');
    s.add('Membuka terminal dan browser berdampingan', 'kebiasaan');
    s.add('Suka kopi tanpa gula', 'anda');
    return s;
}
export const demoKeys = () => new FakeKeyring(['gemini']);
export const demoPrograms = () => ({'9router': '/tidak/ada/9router', claude: '/tidak/ada/claude', ollama: null});
export function demoChat(w) {
    const {chat} = w;
    chat.say('anda', 'pagi, bukain browser dong');
    chat.note('Membuka browser');
    chat.say('veno', 'Pagi. Browser sudah kita tarik ke depan. Kopinya jangan pakai gula, kan?');
    chat.say('anda', 'haha iya. aku mau fokus sampai jam 12, jangan ganggu ya');
    chat.note('Diingat: ingin fokus sampai pukul 12 hari ini', 'Lihat', () => w.go('memory'));
    chat.say('veno', 'Baik. Kita mendekam di sarang sampai jam 12. Panggil saja kalau butuh.');
}
