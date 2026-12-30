"""Telinga Veno: menunggu "hi Veno", lalu menuliskan perintahnya. Semuanya di komputer ini.

Suaranya hanya ada di memori dan dibuang begitu selesai ditulis; tidak ada yang disimpan atau dikirim.
Keluarannya satu baris JSON per kejadian: siap, bangun, teks, batal, salah. Masukannya "diam" dan "dengar", satu per baris.
"""
import collections, json, os, re, subprocess, sys, threading, time

import numpy as np

RATE, FRAME = 16000, 480  # 30 milidetik
PART, HUSH, END, WAIT, LONG = 2.5, .6, 1.1, 7, 20  # detik: panjang sapaan, jeda, akhir perintah, menunggu perintah, perintah terpanjang
REST = 300  # model yang besar dilepas dari memori setelah selama ini
WAKE = re.compile(r"^\W*(?:h?[ae]?[iy]|he|high|hal+o|hel+o)\W*(?:v|f|w|b|ph)[eéi][iy]?n+[aou][hwm]?\b[\s,.!?]*", re.I)  # model yang kecil sering menulisnya menyambung: "Haifeno"
COPIES = re.compile(r"^(.{6,}?)(?:\s*\1)+.*$", re.S)  # model yang kecil kadang mengulang kalimatnya


def say(kind, **more):
    print(json.dumps({"k": kind, **more}, ensure_ascii=False), flush=True)


def woke(text):
    """Sisa kalimat sesudah sapaannya, atau None bila bukan sapaan."""
    m = WAKE.match(text)
    return text[m.end():].strip() if m else None


class Ear:
    """Satu model whisper. Yang diolah hanya sepanjang ucapannya, bukan selalu 30 detik."""

    def __init__(self, name, threads):
        from faster_whisper import WhisperModel
        self.m = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=threads, local_files_only=True)

    def hear(self, audio, pad=3.0):
        import ctranslate2
        n = min(3000, int((len(audio) / RATE + pad) * 50) * 2)
        mel = self.m.feature_extractor(np.concatenate([audio, np.zeros(int(pad * RATE) + 3200, np.float32)]))[:, :n]
        enc = self.m.model.encode(ctranslate2.StorageView.from_array(np.ascontiguousarray(mel[None], dtype=np.float32)))
        odds = dict(self.m.model.detect_language(enc)[0])
        lang = "<|en|>" if odds.get("<|en|>", 0) > odds.get("<|id|>", 0) + odds.get("<|ms|>", 0) else "<|id|>"
        ids = [self.m.hf_tokenizer.token_to_id(t) for t in ("<|startoftranscript|>", lang, "<|transcribe|>", "<|notimestamps|>")]
        r = self.m.model.generate(enc, [ids], beam_size=1, max_length=16 + int(len(audio) / RATE * 9), return_no_speech_prob=True)[0]
        text = self.m.hf_tokenizer.decode(r.sequences_ids[0], skip_special_tokens=True).strip()
        return "" if r.no_speech_prob > .6 else COPIES.sub(r"\1", text)


class Big:
    """Model yang teliti, dimuat selagi pengguna bicara dan dilepas bila lama tidak dipakai."""

    def __init__(self, name, threads):
        self.name, self.threads, self.ear, self.used, self.lock = name, threads, None, 0, threading.Lock()

    def ready(self):
        with self.lock:
            self.used = time.monotonic()
            if not self.ear: self.ear = Ear(self.name, self.threads)
            return self.ear

    def rest(self):
        if self.ear and time.monotonic() - self.used > REST and self.lock.acquire(blocking=False):
            try: self.ear = None
            finally: self.lock.release()


class Voice:
    """Ada orang bicara atau tidak, menurut kerasnya dibanding suara ruangan."""

    def __init__(self): self.floor, self.last = .004, collections.deque(maxlen=6)

    def __call__(self, frame):
        loud = float(np.sqrt(np.mean(frame * frame)))
        self.floor = min(.03, loud if loud < self.floor else self.floor * 1.002 + 1e-7)
        self.last.append(loud > max(.006, self.floor * 3))
        return sum(self.last) >= 3


def listen(frames, small, big, muted=lambda: False):
    voice, before, part = Voice(), collections.deque(maxlen=14), []
    quiet, mode, since = 0, "tunggu", 0  # tunggu: sapaan. lewat: bukan untuk Veno. perintah: sudah disapa
    step = FRAME / RATE

    def finish(audio):
        text = big.ready().hear(audio)
        left = woke(text)
        if left is not None: text = left
        text = text.strip()
        say("teks", teks=text) if re.search(r"\w{2}", text) else say("batal")

    for frame in frames:
        if muted():
            if mode == "perintah": say("batal")
            part, quiet, mode = [], 0, "tunggu"; before.clear(); voice.last.clear(); continue
        on = voice(frame)
        if not part:
            before.append(frame)
            if mode == "perintah":
                since += step
                if since > WAIT: say("batal"); mode = "tunggu"
            if not on: big.rest(); continue
            part, quiet = list(before), 0; before.clear()
            continue
        if mode != "lewat": part.append(frame)
        quiet = 0 if on else quiet + step
        size = len(part) * step
        if mode == "lewat":
            if quiet >= HUSH: part, mode = [], "tunggu"
        elif mode == "tunggu" and (quiet >= HUSH or size >= PART):
            left = woke(small.hear(np.concatenate(part)))
            if left is None: mode, part = ("tunggu", []) if quiet >= HUSH else ("lewat", part[:1]); continue
            say("bangun"); threading.Thread(target=big.ready, daemon=True).start()
            if quiet >= HUSH:
                if len(left) > 2: finish(np.concatenate(part))
                else: mode, since = "perintah", 0
                part = []
            else: mode = "sambung"
        elif mode in ("perintah", "sambung") and (quiet >= END or size >= LONG):
            finish(np.concatenate(part)); part, mode = [], "tunggu"


def chunks(read):
    while len(raw := read(FRAME * 2)) == FRAME * 2: yield np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def main():
    threads = max(1, min(3, (os.cpu_count() or 2) - 1))
    try: small = Ear("base", threads)
    except Exception as e: say("salah", sebab=f"Modelnya tidak bisa dimuat: {e}"[:300]); return 1
    big, quiet = Big("small", threads), threading.Event()

    def orders():
        for line in sys.stdin: quiet.set() if line.strip() == "diam" else quiet.clear()
        os._exit(0)  # Veno sudah tutup
    if len(sys.argv) > 1:  # rekaman, untuk tes
        listen(chunks(open(sys.argv[1], "rb").read), small, big); return 0
    mic = subprocess.Popen(["parec", "--raw", "--format=s16le", f"--rate={RATE}", "--channels=1", "--latency-msec=60", "--client-name=Veno"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    threading.Thread(target=orders, daemon=True).start()
    say("siap")
    try: listen(chunks(mic.stdout.read), small, big, quiet.is_set)
    finally: mic.terminate()
    say("salah", sebab="Mikrofonnya terputus atau tidak bisa dibuka."); return 1


if __name__ == "__main__": sys.exit(main())
