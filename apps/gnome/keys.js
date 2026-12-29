// Kunci API disimpan di keyring sistem, tidak pernah di berkas pengaturan. Jendela hanya tahu ada atau tidaknya.
import Gio from 'gi://Gio';
import Secret from 'gi://Secret?version=1';

for (const f of ['password_store', 'password_clear', 'password_search', 'password_lookup']) Gio._promisify(Secret, f, `${f}_finish`);
const SCHEMA = new Secret.Schema('io.github.irfanulala.Veno', Secret.SchemaFlags.NONE, {provider: Secret.SchemaAttributeType.STRING});

export class Keyring {
    // Hanya mencari keterangannya; isi kuncinya tidak dibuka.
    async has(id) { return (await Secret.password_search(SCHEMA, {provider: id}, Secret.SearchFlags.NONE, null)).length > 0; }
    // Hanya dipanggil tepat sebelum menghubungi penyedianya.
    async get(id) { return Secret.password_lookup(SCHEMA, {provider: id}, null); }
    async save(id, key) { await Secret.password_store(SCHEMA, {provider: id}, Secret.COLLECTION_DEFAULT, `Veno: kunci API ${id}`, key, null); }
    async forget(id) { await Secret.password_clear(SCHEMA, {provider: id}, null); }
}

export class FakeKeyring {
    constructor(ids = []) { this.ids = new Map(ids.map(i => [i, 'palsu'])); }
    async get(id) { return this.ids.get(id) ?? null; }
    async has(id) { return this.ids.has(id); }
    async save(id, key) { this.ids.set(id, key); }
    async forget(id) { this.ids.delete(id); }
}
