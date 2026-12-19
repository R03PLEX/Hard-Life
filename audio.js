// =====================================================================
//  GameAudio — efek suara + musik latar + kontrol volume
//
//  Musik memakai FILE LAGU ASLI dari folder  audio/  (lihat MUSIC di bawah).
//  Jika sebuah file tidak ditemukan, game otomatis memakai musik sintesis
//  multi-instrumen yang disesuaikan dengan konteks adegan.
// =====================================================================
const GameAudio = (() => {
    const TRACK_DIR = "audio/";
    const MUTE_KEY = "sim_keluarga_muted_v1";
    const VOL_KEY = "sim_keluarga_vol_v1";
    const PLAYLIST_ON_KEY = "sim_keluarga_custom_playlist_on_v1";
    const PLAYLIST_IDX_KEY = "sim_keluarga_custom_playlist_idx_v1";
    const IDB_NAME = "sim_keluarga_audio_db_v1";
    const IDB_STORE = "playlist";
    const IDB_ENDING_STORE = "endings";
    const SFX_VOL_KEY = "sim_keluarga_sfx_vol_v1";
    const ENDING_META_KEY = "sim_keluarga_ending_songs_v1";
    // slot lagu ending kustom -> mood musik bawaan yang digantikan
    // Lama adegan ending (detik). Lagu ending kustom dipotong/diulang agar pas dengan durasi ini
    // lalu di-fade out di akhir adegan sehingga tidak berhenti mendadak.
    const ENDING_SCENE_SEC = { good: 60, bad: 20, debt: 20 };
    // Panjang adegan sebenarnya bisa berbeda (mis. pratinjau Admin = 36 dtk); diisi game sebelum ending diputar
    const endingSceneOverride = {};
    const sceneFor = (slot) => endingSceneOverride[slot] || ENDING_SCENE_SEC[slot] || 20;
    const ENDING_FADE_SEC = 3;
    const ENDING_SLOTS = { good: "reunion", bad: "bad_ending", debt: "debt_ending" };
    const ENDING_MOOD_TO_SLOT = { reunion: "good", bad_ending: "bad", debt_ending: "debt" };
    // mood yang boleh memakai playlist sendiri (musik utama, lawan Debt Collector, catur)
    const CUSTOM_MOODS = ["chill", "boss", "chess", "optichess"];
    const isCustomMood = (m) => CUSTOM_MOODS.indexOf(m) !== -1;

    let masterVolume = 0.5;
    try {
        const sv = parseFloat(localStorage.getItem(VOL_KEY));
        if (!isNaN(sv) && sv >= 0 && sv <= 1) masterVolume = sv;
    } catch (_) {}
    // Volume efek suara (SFX) terpisah dari volume musik
    let sfxVolume = masterVolume;
    try {
        const sv2 = parseFloat(localStorage.getItem(SFX_VOL_KEY));
        if (!isNaN(sv2) && sv2 >= 0 && sv2 <= 1) sfxVolume = sv2;
    } catch (_) {}

    // ---- Daftar lagu (file opsional di folder audio/) ----------------
    const MUSIC = {
        chill: [
            { title: "Mice on Venus",     file: "mice_on_venus.mp3" },
            { title: "Wet Hands",         file: "wet_hands.mp3" },
            { title: "Sweden",            file: "sweden.mp3" },
            { title: "Living Mice",       file: "living_mice.mp3" },
            { title: "Subwoofer Lullaby", file: "subwoofer_lullaby.mp3" },
            { title: "Haggstrom",         file: "haggstrom.mp3" },
            { title: "Dry Hands",         file: "dry_hands.mp3" },
            { title: "Minecraft",         file: "minecraft.mp3" }
        ],
        boss:        [{ title: "Pigstep (Boss)",                  file: "pigstep.mp3" }],
        secret:      [{ title: "Ward (Dark-Web)",                 file: "ward.mp3" }],
        sad:         [{ title: "Aria Math",                       file: "aria_math.mp3" }],
        chess:       [{ title: "Grandmaster Pulse",               file: "chess_theme.mp3" }],
        optichess:   [{ title: "Stockfish 19: Neural Duel",       file: "optichess_theme.mp3" }],
        graduation:  [{ title: "Golden Farewell",                 file: "graduation_theme.mp3" }],
        reunion:     [{ title: "Homecoming Symphony",             file: "reunion_theme.mp3" }],
        funeral:     [{ title: "Rain Over Stone",                 file: "funeral_theme.mp3" }],
        bad_ending:  [{ title: "Empty House Elegy",               file: "bad_ending_theme.mp3" }],
        debt_ending: [{ title: "Chains of Debt",                  file: "debt_ending_theme.mp3" }]
    };

    // =====================================================================
    //  EFEK SUARA
    // =====================================================================
    let sfxCtx = null;

    function getSfxCtx() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!sfxCtx) sfxCtx = new AudioCtx();
        if (sfxCtx.state === "suspended") sfxCtx.resume().catch(() => {});
        return sfxCtx;
    }

    function playTone(freq, duration = 0.08, type = "sine", vol = 0.08, delay = 0) {
        const ctx = getSfxCtx();
        if (!ctx || muted || sfxVolume <= 0.001) return;
        const scaledVol = Math.max(0.0002, vol * Math.min(1.4, sfxVolume * 1.4));
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(scaledVol, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    const click = () => playTone(540, 0.05, "triangle", 0.065);
    const spinTick = () => playTone(320 + Math.random() * 180, 0.04, "square", 0.03);
    const win = () => {
        playTone(523.25, 0.12, "triangle", 0.085, 0);
        playTone(659.25, 0.12, "triangle", 0.085, 0.1);
        playTone(783.99, 0.22, "triangle", 0.095, 0.2);
    };
    const lose = () => {
        playTone(260, 0.14, "sawtooth", 0.055, 0);
        playTone(190, 0.24, "sawtooth", 0.055, 0.14);
    };
    const punch = () => {
        playTone(140, 0.1, "square", 0.1, 0);
        playTone(90, 0.12, "sawtooth", 0.09, 0.05);
    };
    const knockDoor = () => {
        playTone(150, 0.08, "triangle", 0.14, 0);
        playTone(135, 0.09, "triangle", 0.14, 0.22);
    };
    const thunder = () => {
        playTone(72, 0.45, "sawtooth", 0.07, 0);
        playTone(54, 0.65, "triangle", 0.08, 0.08);
    };
    const chime = () => {
        playTone(587.33, 0.35, "sine", 0.07, 0);
        playTone(880, 0.55, "sine", 0.06, 0.12);
    };
    const chessMove = () => playTone(210, 0.06, "triangle", 0.11);
    const chessCapture = () => { playTone(170, 0.07, "square", 0.09); playTone(120, 0.1, "triangle", 0.1, 0.04); };
    const chessCheck = () => { playTone(660, 0.09, "triangle", 0.08); playTone(880, 0.14, "triangle", 0.08, 0.09); };
    const PEG_SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.5, 1568];
    const pegHit = (row = 0) => playTone(PEG_SCALE[Math.min(row, PEG_SCALE.length - 1)], 0.07, "sine", 0.05);

    // =====================================================================
    //  MUSIK LATAR
    // =====================================================================
    let muted = false;
    try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (_) {}

    let session = 0;
    let current = null;
    let currentMood = null;
    let lockedTrack = null;
    let trackIdx = {
        chill: 0, boss: 0, secret: 0, sad: 0,
        chess: 0, optichess: 0, graduation: 0, reunion: 0,
        funeral: 0, bad_ending: 0, debt_ending: 0
    };
    const missingFiles = new Set();
    const customFileUrls = new Map();
    let trackListener = null;
    let playlistListener = null;

    let customPlaylist = []; // [{ id, title, url, isCustom: true }]
    let customPlaylistEnabled = false;
    let customPlaylistIdx = 0;
    let bgmPaused = false;

    try {
        customPlaylistEnabled = localStorage.getItem(PLAYLIST_ON_KEY) === "1";
        const savedIdx = parseInt(localStorage.getItem(PLAYLIST_IDX_KEY), 10);
        if (!isNaN(savedIdx) && savedIdx >= 0) customPlaylistIdx = savedIdx;
    } catch (_) {}

    // Mode playlist: acak (shuffle) & ulangi 1 lagu (loop)
    const PLAYLIST_SHUFFLE_KEY = "sim_keluarga_custom_playlist_shuffle_v1";
    const PLAYLIST_LOOP_KEY = "sim_keluarga_custom_playlist_loop_v1";
    let playlistShuffle = false;
    let playlistLoopOne = false;
    let shuffleBag = [];
    let playHistory = [];
    try {
        playlistShuffle = localStorage.getItem(PLAYLIST_SHUFFLE_KEY) === "1";
        playlistLoopOne = localStorage.getItem(PLAYLIST_LOOP_KEY) === "1";
    } catch (_) {}

    function notifyTrack(info) {
        if (trackListener) trackListener(info);
    }

    function notifyPlaylist() {
        if (playlistListener) playlistListener(getPlaylistState());
    }

    function openAudioDb() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) { reject(new Error("No IndexedDB")); return; }
            const req = indexedDB.open(IDB_NAME, 2);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE, { keyPath: "id" });
                }
                if (!db.objectStoreNames.contains(IDB_ENDING_STORE)) {
                    db.createObjectStore(IDB_ENDING_STORE, { keyPath: "id" });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    async function loadPlaylistFromDb() {
        try {
            const db = await openAudioDb();
            const rows = await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, "readonly");
                const store = tx.objectStore(IDB_STORE);
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
            rows.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
            customPlaylist = rows.map(row => {
                const blob = row.blob instanceof Blob ? row.blob : new Blob([row.data], { type: row.type || "audio/mpeg" });
                return {
                    id: row.id,
                    title: row.title,
                    url: URL.createObjectURL(blob),
                    isCustom: true
                };
            });
            if (customPlaylistIdx >= customPlaylist.length) customPlaylistIdx = 0;
            notifyPlaylist();
            if (customPlaylistEnabled && customPlaylist.length > 0 && isCustomMood(currentMood) && !lockedTrack) {
                stopCurrent();
                playCustomPlaylist(customPlaylistIdx, session);
            }
        } catch (_) {}
    }
    loadPlaylistFromDb();

    function playFile(entry, sess, handlers) {
        const srcUrl = entry.url || customFileUrls.get(entry.file) || (TRACK_DIR + entry.file);
        const el = new Audio(srcUrl);
        el.preload = "auto";
        el.volume = masterVolume;
        el.muted = muted;

        // stop() mengosongkan src sehingga elemen lama memicu event "error" belakangan.
        // Tanpa penanda ini, event itu dianggap lagu gagal dan mematikan/melompati playlist.
        let stopped = false;
        el.addEventListener("error", () => {
            if (stopped || sess !== session) return;
            if (entry.file) missingFiles.add(entry.file);
            handlers.onFail();
        }, { once: true });
        el.addEventListener("playing", () => {
            if (!stopped && sess === session) notifyTrack({ title: entry.title, synth: false, isCustom: !!entry.isCustom });
        }, { once: true });
        el.addEventListener("ended", () => {
            if (!stopped && sess === session) handlers.onEnd();
        });

        if (!bgmPaused) {
            const attempt = el.play();
            if (attempt && attempt.catch) {
                attempt.catch((err) => {
                    if (stopped || sess !== session) return;
                    if (err && err.name === "NotAllowedError") {
                        const retry = () => { if (!stopped && sess === session && !bgmPaused) el.play().catch(() => {}); };
                        window.addEventListener("pointerdown", retry, { once: true });
                        window.addEventListener("keydown", retry, { once: true });
                    } else {
                        if (entry.file) missingFiles.add(entry.file);
                        handlers.onFail();
                    }
                });
            }
        } else {
            notifyTrack({ title: entry.title, synth: false, isCustom: !!entry.isCustom });
        }
        return {
            el,
            isFile: true,
            stop() {
                stopped = true;
                el.pause();
                el.removeAttribute("src");
                try { el.load(); } catch (_) {}
            },
            pause() { el.pause(); },
            resume() { if (!stopped) el.play().catch(() => {}); },
            setMuted(v) { el.muted = v; },
            setVol(v) { el.volume = v; }
        };
    }

    // ---- Mesin sintesis multi-timbre ----
    let bgmCtx = null;
    let bgmMaster = null;
    let reverbSend = null;

    function getBgmCtx() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!bgmCtx) {
            bgmCtx = new AudioCtx();
            bgmMaster = bgmCtx.createGain();
            bgmMaster.gain.value = muted ? 0 : masterVolume;
            bgmMaster.connect(bgmCtx.destination);

            const len = Math.floor(bgmCtx.sampleRate * 2.8);
            const ir = bgmCtx.createBuffer(2, len, bgmCtx.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
                const data = ir.getChannelData(ch);
                for (let i = 0; i < len; i++) {
                    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
                }
            }
            const conv = bgmCtx.createConvolver();
            conv.buffer = ir;
            const wet = bgmCtx.createGain();
            wet.gain.value = 0.42;
            conv.connect(wet);
            wet.connect(bgmMaster);
            reverbSend = conv;
        }
        if (bgmCtx.state === "suspended") bgmCtx.resume().catch(() => {});
        return bgmCtx;
    }

    const NOTE_BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    function noteToMidi(name) {
        const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
        if (!m) return null;
        return 12 * (parseInt(m[3], 10) + 1) + NOTE_BASE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
    }
    const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

    function parseLine(line) {
        return line.replace(/\|/g, " ").trim().split(/\s+/).map(tok => {
            const [names, d] = tok.split(":");
            if (names === "K" || names === "S" || names === "H") {
                return { drum: names, midis: [], dur: d ? parseFloat(d) : 1 };
            }
            const midis = names === "R" ? [] : names.split("+").map(noteToMidi).filter(n => n !== null);
            return { drum: null, midis, dur: d ? parseFloat(d) : 1 };
        });
    }

    function playDrum(ctx, bus, kind, t, gainVal) {
        if (kind === "K") {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(130, t);
            osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
            g.gain.setValueAtTime(gainVal * 1.8, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
            osc.connect(g);
            g.connect(bus);
            osc.start(t);
            osc.stop(t + 0.18);
        } else {
            // Snare / Hihat noise burst
            const dur = kind === "S" ? 0.14 : 0.045;
            const bufSize = Math.floor(ctx.sampleRate * dur);
            const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const hp = ctx.createBiquadFilter();
            hp.type = kind === "S" ? "bandpass" : "highpass";
            hp.frequency.value = kind === "S" ? 1800 : 6500;
            const g = ctx.createGain();
            g.gain.setValueAtTime(kind === "S" ? gainVal * 0.9 : gainVal * 0.35, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(hp);
            hp.connect(g);
            g.connect(bus);
            src.start(t);
        }
    }

    function sound(ctx, bus, midi, t, durSec, tr) {
        const freq = midiToFreq(midi);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = tr.wave || "triangle";
        osc.frequency.setValueAtTime(freq, t);
        const vol = tr.gain;

        if (tr.style === "pad" || tr.style === "strings") {
            const a = Math.min(1.1, durSec * 0.35);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(vol, t + a);
            gain.gain.setValueAtTime(vol, t + Math.max(a, durSec - 0.7));
            gain.gain.linearRampToValueAtTime(0.0001, t + durSec + 0.55);
            if (tr.style === "strings") {
                const det = ctx.createOscillator();
                const dg = ctx.createGain();
                det.type = "sawtooth";
                det.frequency.setValueAtTime(freq * 1.004, t);
                dg.gain.setValueAtTime(0.0001, t);
                dg.gain.linearRampToValueAtTime(vol * 0.35, t + a);
                dg.gain.linearRampToValueAtTime(0.0001, t + durSec + 0.5);
                det.connect(dg);
                dg.connect(bus);
                det.start(t);
                det.stop(t + durSec + 0.65);
            }
        } else if (tr.style === "guitar") {
            const tail = Math.min(1.2, durSec * 1.2 + 0.35);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(vol, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0005, t + tail);
            const ch = ctx.createOscillator();
            const cg = ctx.createGain();
            ch.type = "triangle";
            ch.frequency.setValueAtTime(freq * 1.006, t);
            cg.gain.setValueAtTime(vol * 0.45, t);
            cg.gain.exponentialRampToValueAtTime(0.0004, t + tail);
            ch.connect(cg);
            cg.connect(bus);
            ch.start(t);
            ch.stop(t + tail + 0.05);
        } else if (tr.style === "bell") {
            const tail = Math.min(4.0, durSec * 1.6 + 1.2);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(vol, t + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0004, t + tail);
            const p2 = ctx.createOscillator();
            const g2 = ctx.createGain();
            p2.type = "sine";
            p2.frequency.setValueAtTime(freq * 2.756, t);
            g2.gain.setValueAtTime(vol * 0.28, t);
            g2.gain.exponentialRampToValueAtTime(0.0003, t + tail * 0.55);
            p2.connect(g2);
            g2.connect(bus);
            p2.start(t);
            p2.stop(t + tail + 0.05);
        } else {
            const tail = Math.min(3.4, durSec * 1.5 + 0.9);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(vol, t + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0006, t + tail);
            const over = ctx.createOscillator();
            const og = ctx.createGain();
            over.type = "sine";
            over.frequency.setValueAtTime(freq * 2, t);
            og.gain.setValueAtTime(vol * 0.22, t);
            og.gain.exponentialRampToValueAtTime(0.0004, t + tail * 0.5);
            over.connect(og);
            og.connect(bus);
            over.start(t);
            over.stop(t + tail + 0.05);
        }

        osc.connect(gain);
        gain.connect(bus);
        osc.start(t);
        const stopAfter = (tr.style === "pad" || tr.style === "strings") ? durSec + 0.65 : 3.6;
        osc.stop(t + stopAfter);
    }

    function playSynth(piece, sess, handlers) {
        const ctx = getBgmCtx();
        if (!ctx) { handlers.onEnd(); return { stop() {}, setMuted() {}, setVol() {} }; }

        const bus = ctx.createGain();
        bus.gain.value = 1;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = piece.cutoff || 3400;
        bus.connect(lp);
        lp.connect(bgmMaster);
        lp.connect(reverbSend);

        const spb = 60 / piece.bpm;
        const cycles = piece.cycles || Infinity;
        const startAt = ctx.currentTime + 0.15;
        const tracks = piece.tracks.map(tr => ({
            ...tr, events: parseLine(tr.line), idx: 0, next: startAt, cycle: 0
        }));
        notifyTrack({ title: piece.label, synth: true });

        let finished = false;
        const timer = setInterval(() => {
            if (sess !== session) return;
            const horizon = ctx.currentTime + 1.4;
            let allDone = true;
            let endTime = 0;
            tracks.forEach(tr => {
                while (tr.next < horizon && tr.cycle < cycles) {
                    const ev = tr.events[tr.idx];
                    if (ev.drum) {
                        playDrum(ctx, bus, ev.drum, tr.next, tr.gain);
                    } else {
                        ev.midis.forEach(m => sound(ctx, bus, m, tr.next, ev.dur * spb, tr));
                    }
                    tr.next += ev.dur * spb;
                    tr.idx++;
                    if (tr.idx >= tr.events.length) { tr.idx = 0; tr.cycle++; }
                }
                if (tr.cycle < cycles) allDone = false;
                endTime = Math.max(endTime, tr.next);
            });
            if (allDone && !finished && ctx.currentTime > endTime + 1.1) {
                finished = true;
                clearInterval(timer);
                handlers.onEnd();
            }
        }, 200);

        return {
            stop() {
                clearInterval(timer);
                const now = ctx.currentTime;
                bus.gain.cancelScheduledValues(now);
                bus.gain.setTargetAtTime(0, now, 0.08);
                setTimeout(() => { try { bus.disconnect(); lp.disconnect(); } catch (_) {} }, 600);
            },
            pause() { if (bgmCtx && bgmCtx.state === "running") bgmCtx.suspend().catch(() => {}); },
            resume() { if (bgmCtx && bgmCtx.state === "suspended") bgmCtx.resume().catch(() => {}); },
            setMuted() { if (bgmMaster) bgmMaster.gain.value = muted ? 0 : masterVolume; },
            setVol() { if (bgmMaster) bgmMaster.gain.value = muted ? 0 : masterVolume; }
        };
    }

    // ---- Komposisi sintesis per suasana & adegan ----
    const SYNTH = {
        chill: [
            {
                label: "Mice on Venus (Synth)", bpm: 54, cycles: 3,
                tracks: [
                    { wave: "triangle", style: "pluck", gain: 0.1, line: "E4:1.5 G4:.5 C5:2 | B4:1.5 G4:.5 A4:2 | G4:1 E4:1 D4:1 E4:1 | C4:4 | E4:1.5 G4:.5 D5:2 | C5:1.5 A4:.5 B4:2 | A4:1 G4:1 E4:1 D4:1 | C4:3 R:1" },
                    { wave: "sine", style: "pad", gain: 0.06, line: "C3+G3:4 | G2+D3:4 | A2+E3:4 | F2+C3:4 | C3+G3:4 | F2+C3:4 | G2+D3:4 | C3+G3:4" }
                ]
            },
            {
                label: "Wet Hands (Synth)", bpm: 52, cycles: 3,
                tracks: [
                    { wave: "triangle", style: "pluck", gain: 0.1, line: "A4:2 C5:1 B4:1 | A4:1.5 E4:.5 F4:2 | G4:2 E4:1 D4:1 | E4:4 | A4:2 C5:1 E5:1 | D5:1.5 C5:.5 B4:2 | A4:1 G4:1 E4:1 F4:1 | E4:3 R:1" },
                    { wave: "sine", style: "pad", gain: 0.06, line: "A2+E3:4 | F2+C3:4 | C3+G3:4 | E2+B2:4 | A2+E3:4 | D3+A3:4 | F2+C3:4 | E2+B2:4" }
                ]
            },
            {
                label: "Sweden (Synth)", bpm: 56, cycles: 3,
                tracks: [
                    { wave: "triangle", style: "pluck", gain: 0.1, line: "F4:1 A4:1 C5:2 | E5:1.5 C5:.5 A4:2 | G4:1 A4:1 Bb4:1 A4:1 | F4:4 | C5:1 A4:1 F4:1 G4:1 | A4:2 C5:2 | D5:1.5 C5:.5 A4:1 G4:1 | F4:3 R:1" },
                    { wave: "sine", style: "pad", gain: 0.06, line: "F2+C3:4 | Bb2+F3:4 | C3+G3:4 | F2+C3:4 | D3+A3:4 | Bb2+F3:4 | C3+G3:4 | F2+C3:4" }
                ]
            }
        ],
        boss: [{
            label: "Pigstep — Debt Duel (Synth)", bpm: 128, cutoff: 1900,
            tracks: [
                { wave: "sawtooth", style: "pluck", gain: 0.075, line: "A1:.5 A1:.5 R:.5 A1:.5 C2:.5 A1:.5 E2:.5 D2:.5 | A1:.5 A1:.5 R:.5 A1:.5 C2:.5 A1:.5 E2:.5 D2:.5 | F1:.5 F1:.5 R:.5 F1:.5 A1:.5 F1:.5 C2:.5 B1:.5 | E1:.5 E1:.5 R:.5 E1:.5 G#1:.5 E1:.5 B1:.5 A1:.5" },
                { wave: "square", style: "pluck", gain: 0.032, line: "A3:1 C4:1 E4:1 D4:1 | A3:1 C4:1 E4:2 | F3:1 A3:1 C4:1 B3:1 | B3:2 G#3:2" },
                { gain: 0.055, line: "K:1 S:1 K:1 S:1 | K:.5 K:.5 S:1 K:1 S:1 | K:1 S:1 K:1 S:1 | K:.5 K:.5 S:1 K:.5 K:.5 S:1" }
            ]
        }],
        secret: [{
            label: "Ward — Dark-Web (Synth)", bpm: 68, cutoff: 2400,
            tracks: [
                { wave: "sine", style: "pad", gain: 0.08, line: "D2:4 | Bb1:4 | G1:4 | A1:4" },
                { wave: "sine", style: "bell", gain: 0.09, line: "R:2 A4:1 G4:1 | F4:2 E4:2 | R:2 D4:1 E4:1 | C#4:4" }
            ]
        }],
        chess: [{
            label: "Grandmaster Pulse (Synth)", bpm: 84, cutoff: 2800,
            tracks: [
                { wave: "triangle", style: "pluck", gain: 0.085, line: "D4:1 F4:1 A4:1 C5:1 | Bb4:1 A4:1 G4:2 | C4:1 E4:1 G4:1 Bb4:1 | A4:2 F4:2 | D4:1 F4:1 A4:1 D5:1 | C5:1 Bb4:1 A4:2 | G4:1 Bb4:1 A4:1 G4:1 | E4:4" },
                { wave: "sine", style: "pad", gain: 0.055, line: "D2+A2:4 | G2+D3:4 | C2+G2:4 | F2+C3:4 | D2+A2:4 | A2+E3:4 | G2+Bb2:4 | A2+E3:4" }
            ]
        }],
        optichess: [{
            label: "Stockfish 19: Neural Duel", bpm: 138, cutoff: 2600,
            tracks: [
                { wave: "sawtooth", style: "pluck", gain: 0.06, line: "E2:.5 E2:.5 E3:.5 E2:.5 G2:.5 E2:.5 B2:.5 A2:.5 | C2:.5 C2:.5 C3:.5 C2:.5 G2:.5 C2:.5 B2:.5 G2:.5 | D2:.5 D2:.5 D3:.5 D2:.5 A2:.5 D2:.5 F#2:.5 A2:.5 | B1:.5 B1:.5 B2:.5 B1:.5 F#2:.5 B1:.5 D#2:.5 F#2:.5" },
                { wave: "square", style: "pluck", gain: 0.038, line: "E4:1 G4:1 B4:1 E5:1 | D5:1.5 C5:.5 B4:2 | A4:1 C5:1 E5:1 D5:1 | B4:2 F#4:2" },
                { gain: 0.05, line: "K:1 H:.5 H:.5 S:1 H:1 | K:1 K:.5 H:.5 S:1 H:1 | K:1 H:.5 H:.5 S:1 H:1 | K:.5 K:.5 S:1 K:.5 S:.5 S:1" }
            ]
        }],
        graduation: [{
            label: "Golden Farewell (Synth)", bpm: 64, cutoff: 3200,
            tracks: [
                { wave: "triangle", style: "pluck", gain: 0.1, line: "G4:1 B4:1 D5:2 | C5:1.5 B4:.5 A4:2 | B4:1 D5:1 G5:2 | F#5:1.5 D5:.5 D5:2 | E5:1 D5:1 C5:1 B4:1 | A4:2 D5:2 | B4:1.5 A4:.5 G4:2 | G4:4" },
                { wave: "sine", style: "strings", gain: 0.06, line: "G2+D3+B3:4 | C3+G3+E4:4 | G2+D3+B3:4 | D2+A2+F#3:4 | C3+G3+E4:4 | D2+A2+F#3:4 | E2+B2+G3:4 | G2+D3+B3:4" }
            ]
        }],
        reunion: [{
            label: "Homecoming Symphony (Synth)", bpm: 72, cutoff: 3600,
            tracks: [
                { wave: "triangle", style: "pluck", gain: 0.11, line: "C5:1.5 D5:.5 E5:2 | G5:1.5 E5:.5 D5:2 | F5:1 E5:1 D5:1 C5:1 | D5:3 R:1 | E5:1.5 F5:.5 G5:2 | A5:1.5 G5:.5 E5:2 | D5:1 F5:1 E5:1 D5:1 | C5:4" },
                { wave: "sine", style: "strings", gain: 0.07, line: "C3+G3+E4:4 | G2+D3+B3:4 | F2+C3+A3:4 | G2+D3+B3:4 | C3+G3+E4:4 | A2+E3+C4:4 | F2+C3+G3:4 | C3+G3+E4:4" },
                { wave: "sine", style: "bell", gain: 0.045, line: "C6:4 | R:4 | F5:4 | G5:4 | C6:4 | R:4 | G5:4 | C6:4" }
            ]
        }],
        funeral: [{
            label: "Rain Over Stone (Synth)", bpm: 44, cutoff: 2100,
            tracks: [
                { wave: "sine", style: "pluck", gain: 0.1, line: "E4:3 G4:1 | F#4:3 D4:1 | E4:2 B3:2 | E4:4 | G4:3 A4:1 | F#4:3 E4:1 | D4:2 C4:2 | B3:4" },
                { wave: "sine", style: "strings", gain: 0.065, line: "E2+B2:4 | D2+A2:4 | C2+G2:4 | B1+F#2:4 | E2+B2:4 | D2+A2:4 | C2+G2:4 | B1+F#2:4" },
                { wave: "sine", style: "bell", gain: 0.05, line: "E3:4 | R:4 | C3:4 | R:4 | E3:4 | R:4 | B2:4 | R:4" }
            ]
        }],
        bad_ending: [{
            label: "Empty House Elegy (Synth)", bpm: 42, cutoff: 1950,
            tracks: [
                { wave: "sine", style: "pluck", gain: 0.1, line: "A4:3 G4:1 | F4:3 E4:1 | D4:2 E4:2 | A3:4 | A4:3 C5:1 | B4:3 A4:1 | G4:2 F4:2 | E4:4" },
                { wave: "sine", style: "strings", gain: 0.07, line: "A2+E3:4 | D3+A3:4 | Bb2+F3:4 | A2+E3:4 | F2+C3:4 | G2+D3:4 | E2+B2:4 | A2+E3:4" }
            ]
        }],
        debt_ending: [{
            label: "Chains of Debt (Synth)", bpm: 88, cutoff: 1700,
            tracks: [
                { wave: "sawtooth", style: "strings", gain: 0.06, line: "C2+G2:4 | Ab1+Eb2:4 | F1+C2:4 | G1+D2:4" },
                { wave: "triangle", style: "bell", gain: 0.08, line: "C5:1 R:1 Eb5:1 R:1 | Ab4:1 R:1 G4:1 R:1 | F4:1 R:1 Ab4:1 R:1 | G4:2 B3:2" },
                { gain: 0.055, line: "K:1 R:1 K:1 R:1 | K:1 R:1 S:1 R:1 | K:1 R:1 K:1 R:1 | K:1 S:1 K:.5 K:.5 S:1" }
            ]
        }],
        sad: [{
            label: "Duka (Synth)", bpm: 46, cutoff: 2600,
            tracks: [
                { wave: "sine", style: "pluck", gain: 0.11, line: "A4:3 G4:1 | F4:3 E4:1 | D4:2 E4:2 | A3:4" },
                { wave: "sine", style: "pad", gain: 0.06, line: "A2+E3:4 | D3+A3:4 | Bb2+F3:4 | A2+E3:4" }
            ]
        }]
    };

    function stopCurrent() {
        session++;
        if (current) { try { current.stop(); } catch (_) {} current = null; }
    }

    function playEntry(mood, idx, sess, opts = {}) {
        const list = MUSIC[mood];
        const entry = list[idx % list.length];
        const synthList = SYNTH[mood] || SYNTH.sad;
        const piece = synthList[idx % synthList.length];

        const finish = () => {
            if (sess !== session) return;
            if (opts.onEnd) { opts.onEnd(); return; }
            const nextIdx = mood === "chill" ? (idx + 1) % list.length : idx;
            trackIdx[mood] = nextIdx;
            if (current) { try { current.stop(); } catch (_) {} current = null; }
            playEntry(mood, nextIdx, sess);
        };
        const useSynth = () => {
            if (sess !== session) return;
            if (current) { try { current.stop(); } catch (_) {} }
            current = playSynth(piece, sess, { onEnd: finish });
        };

        if (missingFiles.has(entry.file)) {
            useSynth();
        } else {
            current = playFile(entry, sess, { onEnd: finish, onFail: useSynth });
        }
    }

    // Pilih lagu berikutnya: mode acak memakai "kantong" supaya semua lagu terputar dulu sebelum ada yang diulang
    function pickShuffleIdx(fromIdx) {
        const n = customPlaylist.length;
        if (n <= 1) return 0;
        shuffleBag = shuffleBag.filter(i => i < n && i !== fromIdx);
        if (!shuffleBag.length) {
            shuffleBag = [];
            for (let i = 0; i < n; i++) if (i !== fromIdx) shuffleBag.push(i);
            for (let i = shuffleBag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [shuffleBag[i], shuffleBag[j]] = [shuffleBag[j], shuffleBag[i]];
            }
        }
        return shuffleBag.pop();
    }

    function nextAutoIdx(fromIdx) {
        const n = customPlaylist.length;
        if (playlistShuffle) {
            playHistory.push(fromIdx);
            if (playHistory.length > 60) playHistory.shift();
            return pickShuffleIdx(fromIdx);
        }
        return (fromIdx + 1) % n; // lagu terakhir -> kembali ke lagu pertama (playlist berputar terus)
    }

    function playCustomPlaylist(idx, sess) {
        if (!customPlaylist.length) return false;
        const safeIdx = ((idx % customPlaylist.length) + customPlaylist.length) % customPlaylist.length;
        customPlaylistIdx = safeIdx;
        try { localStorage.setItem(PLAYLIST_IDX_KEY, String(customPlaylistIdx)); } catch (_) {}
        const entry = customPlaylist[safeIdx];
        notifyPlaylist();
        current = playFile(entry, sess, {
            onEnd: () => {
                if (sess !== session) return;
                if (current) { try { current.stop(); } catch (_) {} current = null; }
                // Loop 1 lagu: ulang lagu yang sama; selain itu lanjut ke lagu berikutnya (berputar)
                const nextIdx = playlistLoopOne ? safeIdx : nextAutoIdx(safeIdx);
                playCustomPlaylist(nextIdx, sess);
            },
            onFail: () => {
                if (sess !== session) return;
                if (current) { try { current.stop(); } catch (_) {} current = null; }
                if (customPlaylist.length > 1) {
                    playCustomPlaylist(nextAutoIdx(safeIdx), sess);
                } else {
                    playEntry(currentMood || "chill", trackIdx[currentMood || "chill"] || 0, sess);
                }
            }
        });
        if (current) {
            current.isCustomPl = true;
            if (current.el) current.el.loop = playlistLoopOne; // loop mulus tanpa jeda
        }
        return true;
    }

    function startMoodMusic(mood) {
        // Pratinjau lagu ending di Pengaturan berhenti kalau game ganti suasana
        if (lockedTrack === "ending_preview") {
            lockedTrack = null;
            previewingSlot = null;
            notifyEndingSongs();
        }
        if (lockedTrack) return;
        if (!MUSIC[mood]) return;

        // Lagu ending kustom menggantikan lagu ending bawaan
        const endSlot = ENDING_MOOD_TO_SLOT[mood];
        if (endSlot && endingSongs[endSlot] && endingSongs[endSlot].url) {
            if (currentMood === mood && current) return;
            stopCurrent();
            currentMood = mood;
            playEndingClip(endSlot, mood, session);
            return;
        }

        const wantsCustom = isCustomMood(mood) && customPlaylistEnabled && customPlaylist.length > 0;
        if (wantsCustom && current && current.isCustomPl) {
            // Playlist sendiri sudah main: lanjut tanpa mengulang dari awal
            currentMood = mood;
            return;
        }
        if (currentMood === mood && current) {
            if (!wantsCustom) return;
        }
        stopCurrent();
        currentMood = mood;
        const sess = session;
        if (wantsCustom) {
            playCustomPlaylist(customPlaylistIdx, sess);
        } else {
            playEntry(mood, trackIdx[mood] || 0, sess);
        }
    }

    function playFullTrack(key, onDone) {
        if (!MUSIC[key]) return false;
        stopCurrent();
        currentMood = null;
        lockedTrack = key;
        const sess = session;
        playEntry(key, 0, sess, {
            onEnd: () => {
                if (sess !== session) return;
                if (current) { try { current.stop(); } catch (_) {} current = null; }
                lockedTrack = null;
                notifyTrack(null);
                if (onDone) onDone();
            }
        });
        return true;
    }

    function stopBgm(force = false) {
        if (lockedTrack && !force) return;
        stopCurrent();
        lockedTrack = null;
        currentMood = null;
        notifyTrack(null);
    }

    function setPaused(val) {
        bgmPaused = !!val;
        // Tombol jeda playlist hanya mengatur musik/playlist; lagu ending & pratinjau tidak ikut terjeda
        if (current && !current.isEndingClip) {
            if (bgmPaused && current.pause) current.pause();
            else if (!bgmPaused && current.resume) current.resume();
        }
        notifyPlaylist();
        return bgmPaused;
    }

    function togglePause() {
        return setPaused(!bgmPaused);
    }

    function getPlaylistState() {
        return {
            enabled: customPlaylistEnabled,
            idx: customPlaylistIdx,
            paused: bgmPaused,
            shuffle: playlistShuffle,
            loopOne: playlistLoopOne,
            tracks: customPlaylist.map(t => ({ id: t.id, title: t.title }))
        };
    }

    function setPlaylistShuffle(val) {
        playlistShuffle = !!val;
        shuffleBag = [];
        playHistory = [];
        try { localStorage.setItem(PLAYLIST_SHUFFLE_KEY, playlistShuffle ? "1" : "0"); } catch (_) {}
        notifyPlaylist();
        return playlistShuffle;
    }

    function setPlaylistLoopOne(val) {
        playlistLoopOne = !!val;
        try { localStorage.setItem(PLAYLIST_LOOP_KEY, playlistLoopOne ? "1" : "0"); } catch (_) {}
        if (current && current.isCustomPl && current.el) current.el.loop = playlistLoopOne;
        notifyPlaylist();
        return playlistLoopOne;
    }

    function setCustomPlaylistEnabled(val) {
        customPlaylistEnabled = !!val;
        try { localStorage.setItem(PLAYLIST_ON_KEY, customPlaylistEnabled ? "1" : "0"); } catch (_) {}
        if (isCustomMood(currentMood) && !lockedTrack) {
            stopCurrent();
            const sess = session;
            if (customPlaylistEnabled && customPlaylist.length > 0) {
                playCustomPlaylist(customPlaylistIdx, sess);
            } else {
                playEntry(currentMood || "chill", trackIdx[currentMood || "chill"] || 0, sess);
            }
        }
        notifyPlaylist();
        return customPlaylistEnabled;
    }

    function playPlaylistTrack(index) {
        if (!customPlaylist.length) return;
        customPlaylistIdx = ((index % customPlaylist.length) + customPlaylist.length) % customPlaylist.length;
        try { localStorage.setItem(PLAYLIST_IDX_KEY, String(customPlaylistIdx)); } catch (_) {}
        bgmPaused = false;
        if (customPlaylistEnabled && !lockedTrack) {
            stopCurrent();
            if (!isCustomMood(currentMood)) currentMood = "chill";
            playCustomPlaylist(customPlaylistIdx, session);
        } else {
            notifyPlaylist();
        }
    }

    function nextPlaylistTrack() {
        if (!customPlaylist.length) return;
        if (playlistShuffle) {
            playHistory.push(customPlaylistIdx);
            if (playHistory.length > 60) playHistory.shift();
            playPlaylistTrack(pickShuffleIdx(customPlaylistIdx));
        } else {
            playPlaylistTrack(customPlaylistIdx + 1);
        }
    }

    function prevPlaylistTrack() {
        if (!customPlaylist.length) return;
        if (playlistShuffle && playHistory.length) {
            playPlaylistTrack(playHistory.pop());
        } else {
            playPlaylistTrack(customPlaylistIdx - 1);
        }
    }

    async function removePlaylistTrack(id) {
        const idx = customPlaylist.findIndex(t => t.id === id);
        if (idx === -1) return;
        const removed = customPlaylist.splice(idx, 1)[0];
        if (removed && removed.url) {
            try { URL.revokeObjectURL(removed.url); } catch (_) {}
        }
        try {
            const db = await openAudioDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, "readwrite");
                tx.objectStore(IDB_STORE).delete(id);
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
            });
        } catch (_) {}

        if (customPlaylist.length === 0) {
            customPlaylistIdx = 0;
            if (customPlaylistEnabled && isCustomMood(currentMood) && !lockedTrack) {
                stopCurrent();
                playEntry(currentMood || "chill", trackIdx[currentMood || "chill"] || 0, session);
            }
        } else {
            if (idx < customPlaylistIdx) customPlaylistIdx--;
            if (customPlaylistIdx >= customPlaylist.length) customPlaylistIdx = 0;
            if (customPlaylistEnabled && idx === customPlaylistIdx && isCustomMood(currentMood) && !lockedTrack) {
                stopCurrent();
                playCustomPlaylist(customPlaylistIdx, session);
            }
        }
        try { localStorage.setItem(PLAYLIST_IDX_KEY, String(customPlaylistIdx)); } catch (_) {}
        notifyPlaylist();
    }

    async function clearPlaylist() {
        customPlaylist.forEach(t => { if (t.url) try { URL.revokeObjectURL(t.url); } catch (_) {} });
        customPlaylist = [];
        customPlaylistIdx = 0;
        try { localStorage.setItem(PLAYLIST_IDX_KEY, "0"); } catch (_) {}
        try {
            const db = await openAudioDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, "readwrite");
                tx.objectStore(IDB_STORE).clear();
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
            });
        } catch (_) {}
        if (customPlaylistEnabled && isCustomMood(currentMood) && !lockedTrack) {
            stopCurrent();
            playEntry(currentMood || "chill", trackIdx[currentMood || "chill"] || 0, session);
        }
        notifyPlaylist();
    }

    function setMuted(v) {
        muted = !!v;
        try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (_) {}
        if (bgmMaster) bgmMaster.gain.value = muted ? 0 : masterVolume;
        if (current && current.setMuted) current.setMuted(muted);
    }

    function setVolume(v) {
        const clamped = Math.max(0, Math.min(1, Number(v)));
        if (isNaN(clamped)) return;
        masterVolume = clamped;
        try { localStorage.setItem(VOL_KEY, String(masterVolume)); } catch (_) {}
        if (bgmMaster) bgmMaster.gain.value = muted ? 0 : masterVolume;
        if (current && current.setVol) current.setVol(masterVolume);
    }


    // =====================================================================
    //  LAGU ENDING KUSTOM (ganti lagu Good / Bad / Debt Ending + rentang detik)
    // =====================================================================
    // endingSongs[slot] = { title, url, duration, start, end, loop } | null
    const endingSongs = { good: null, bad: null, debt: null };
    let endingListener = null;
    let previewingSlot = null;

    function notifyEndingSongs() {
        if (endingListener) endingListener(getEndingSongs());
    }

    function getEndingSongs() {
        const out = {};
        Object.keys(ENDING_SLOTS).forEach(slot => {
            const s = endingSongs[slot];
            out[slot] = s ? {
                title: s.title, duration: s.duration, start: s.start, end: s.end,
                scene: ENDING_SCENE_SEC[slot],
                // sisa lagu setelah titik mulai lebih pendek dari adegan -> lagu akan diulang
                tooShort: s.duration > 0 && (s.duration - s.start) < ENDING_SCENE_SEC[slot] - 0.05
            } : null;
        });
        out.previewing = previewingSlot;
        return out;
    }

    function saveEndingMeta() {
        const meta = {};
        Object.keys(ENDING_SLOTS).forEach(slot => {
            const s = endingSongs[slot];
            if (s) meta[slot] = { title: s.title, duration: s.duration, start: s.start, end: s.end, loop: s.loop };
        });
        try { localStorage.setItem(ENDING_META_KEY, JSON.stringify(meta)); } catch (_) {}
    }

    function probeDuration(url) {
        return new Promise((resolve) => {
            const a = new Audio();
            let settled = false;
            const finish = (v) => { if (!settled) { settled = true; resolve(v); } };
            a.preload = "metadata";
            a.addEventListener("loadedmetadata", () => finish(isFinite(a.duration) ? a.duration : 0), { once: true });
            a.addEventListener("error", () => finish(-1), { once: true });
            setTimeout(() => finish(0), 6000);
            a.src = url;
        });
    }

    function round1(n) { return Math.round(n * 10) / 10; }

    // Jendela lagu = [start, start + lama adegan]; "end" selalu mengikuti lama adegan.
    function normalizeEnding(s, slot) {
        const dur = s.duration > 0 ? s.duration : 0;
        let start = Math.max(0, Number(s.start) || 0);
        if (dur > 0 && start > dur - 0.5) start = Math.max(0, dur - 0.5);
        s.start = round1(start);
        const winEnd = s.start + (ENDING_SCENE_SEC[slot] || 20);
        s.end = round1(dur > 0 ? Math.min(dur, winEnd) : winEnd);
        s.loop = true;
        return s;
    }

    async function loadEndingSongsFromDb() {
        let meta = {};
        try { meta = JSON.parse(localStorage.getItem(ENDING_META_KEY)) || {}; } catch (_) {}
        try {
            const db = await openAudioDb();
            const rows = await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_ENDING_STORE, "readonly");
                const req = tx.objectStore(IDB_ENDING_STORE).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
            rows.forEach(row => {
                if (!ENDING_SLOTS[row.id]) return;
                const blob = row.blob instanceof Blob ? row.blob : new Blob([row.data], { type: row.type || "audio/mpeg" });
                const m = meta[row.id] || {};
                endingSongs[row.id] = normalizeEnding({
                    title: row.title || m.title || row.id,
                    url: URL.createObjectURL(blob),
                    duration: m.duration || 0,
                    start: m.start || 0,
                    end: 0,
                    loop: true
                }, row.id);
            });
            notifyEndingSongs();
        } catch (_) {}
    }
    loadEndingSongsFromDb();

    async function setEndingSong(slot, file) {
        if (!ENDING_SLOTS[slot] || !file) return { ok: false, reason: "slot" };
        const url = URL.createObjectURL(file);
        const duration = await probeDuration(url);
        if (duration < 0) {
            try { URL.revokeObjectURL(url); } catch (_) {}
            return { ok: false, reason: "invalid" };
        }
        const old = endingSongs[slot];
        if (old && old.url) { try { URL.revokeObjectURL(old.url); } catch (_) {} }
        endingSongs[slot] = normalizeEnding({
            title: file.name.replace(/\.[^/.]+$/, ""),
            url, duration, start: 0, end: 0, loop: true
        }, slot);
        saveEndingMeta();
        try {
            const db = await openAudioDb();
            const buf = await file.arrayBuffer();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_ENDING_STORE, "readwrite");
                tx.objectStore(IDB_ENDING_STORE).put({
                    id: slot, title: endingSongs[slot].title, type: file.type || "audio/mpeg", data: buf, addedAt: Date.now()
                });
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
            });
        } catch (_) {}
        notifyEndingSongs();
        return { ok: true };
    }

    function updateEndingSong(slot, patch) {
        const s = endingSongs[slot];
        if (!s) return;
        if (patch.start !== undefined) s.start = Number(patch.start) || 0;
        normalizeEnding(s, slot);
        saveEndingMeta();
        notifyEndingSongs();
    }

    async function removeEndingSong(slot) {
        const s = endingSongs[slot];
        if (!s) return;
        if (previewingSlot === slot) stopEndingPreview();
        if (s.url) { try { URL.revokeObjectURL(s.url); } catch (_) {} }
        endingSongs[slot] = null;
        saveEndingMeta();
        try {
            const db = await openAudioDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_ENDING_STORE, "readwrite");
                tx.objectStore(IDB_ENDING_STORE).delete(slot);
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
            });
        } catch (_) {}
        notifyEndingSongs();
    }

    // Memutar potongan lagu selama TEPAT satu adegan ending:
    //  - mulai dari detik `start`
    //  - kalau lagu lebih pendek dari adegan, bagian itu diulang sampai adegan selesai
    //  - 3 detik terakhir adegan di-fade out, lalu berhenti (tidak terpotong mendadak)
    function playClip(cfg, sess, handlers, sceneSecArg) {
        const el = new Audio(cfg.url);
        el.preload = "auto";
        el.muted = muted;
        const start = Math.max(0, cfg.start || 0);
        const sceneSec = sceneSecArg || 20;
        const winEnd = cfg.duration > 0 ? Math.min(cfg.duration, start + sceneSec) : (cfg.end > start ? cfg.end : 0);
        let baseVol = masterVolume;
        let elapsed = 0;
        let lastTick = 0;
        let timer = null;
        let finished = false;
        let stopped = false;
        let begun = false;

        const applyVol = () => {
            const left = sceneSec - elapsed;
            const k = left >= ENDING_FADE_SEC ? 1 : Math.max(0, left / ENDING_FADE_SEC);
            el.volume = Math.max(0, Math.min(1, baseVol * k));
        };
        applyVol();

        const clearTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
        const seekStart = () => { try { el.currentTime = start; } catch (_) {} };
        const restart = () => { seekStart(); if (!stopped) el.play().catch(() => {}); };
        const done = () => {
            if (finished || stopped) return;
            finished = true;
            clearTimer();
            el.pause();
            if (handlers.onEnd) handlers.onEnd();
        };
        const begin = () => {
            if (begun || stopped) return;
            begun = true;
            seekStart();
            lastTick = performance.now();
            // Jeda playlist TIDAK memengaruhi lagu ending / pratinjau: keduanya punya kontrol sendiri
            const attempt = el.play();
            if (attempt && attempt.catch) {
                attempt.catch((err) => {
                    if (stopped || sess !== session) return;
                    if (err && err.name === "NotAllowedError") {
                        const retry = () => { if (!stopped && sess === session) el.play().catch(() => {}); };
                        window.addEventListener("pointerdown", retry, { once: true });
                        window.addEventListener("keydown", retry, { once: true });
                    } else if (handlers.onFail) {
                        handlers.onFail();
                    }
                });
            }
        };

        el.addEventListener("error", () => {
            if (stopped || sess !== session || finished) return;
            clearTimer();
            if (handlers.onFail) handlers.onFail();
        }, { once: true });
        el.addEventListener("playing", () => {
            if (!stopped && sess === session) notifyTrack({ title: cfg.title, synth: false, isCustom: true });
        }, { once: true });
        el.addEventListener("ended", () => {
            if (stopped || sess !== session || finished) return;
            if (elapsed < sceneSec - 0.1) restart(); else done();
        });

        timer = setInterval(() => {
            if (stopped || sess !== session) { clearTimer(); return; }
            const now = performance.now();
            const dt = Math.max(0, Math.min(0.25, (now - lastTick) / 1000));
            lastTick = now;
            if (!begun || el.paused) return;
            elapsed += dt;
            applyVol();
            if (elapsed >= sceneSec) { done(); return; }
            if (winEnd && el.currentTime >= winEnd) restart(); // lagu lebih pendek dari adegan: ulang
        }, 40);

        if (el.readyState >= 1) begin();
        else el.addEventListener("loadedmetadata", begin, { once: true });

        return {
            el,
            isFile: true,
            isEndingClip: true,
            stop() {
                stopped = true;
                clearTimer();
                el.pause();
                el.removeAttribute("src");
                try { el.load(); } catch (_) {}
            },
            pause() { el.pause(); },
            resume() { if (begun && !stopped) { lastTick = performance.now(); el.play().catch(() => {}); } },
            setMuted(v) { el.muted = v; },
            setVol(v) { baseVol = v; applyVol(); }
        };
    }

    function playEndingClip(slot, mood, sess) {
        const cfg = endingSongs[slot];
        if (!cfg) { playEntry(mood, trackIdx[mood] || 0, sess); return; }
        current = playClip(cfg, sess, {
            onEnd: () => { /* klip selesai (tanpa ulang): hening sampai ending ditutup */ },
            onFail: () => {
                if (sess !== session) return;
                if (current) { try { current.stop(); } catch (_) {} current = null; }
                playEntry(mood, trackIdx[mood] || 0, sess);
            }
        }, sceneFor(slot));
    }

    // Dipanggil game sebelum adegan ending dimulai agar lagu pas dengan lama adegan yang sebenarnya
    function setEndingSceneLength(mood, sec) {
        const slot = ENDING_MOOD_TO_SLOT[mood];
        if (slot && sec > 0) endingSceneOverride[slot] = sec;
    }

    function previewEndingSong(slot, onDone) {
        const cfg = endingSongs[slot];
        if (!cfg) return false;
        stopCurrent();
        currentMood = null;
        lockedTrack = "ending_preview";
        previewingSlot = slot;
        const sess = session;
        const finish = () => {
            if (sess !== session) return;
            if (current) { try { current.stop(); } catch (_) {} current = null; }
            lockedTrack = null;
            previewingSlot = null;
            notifyTrack(null);
            notifyEndingSongs();
            if (onDone) onDone();
        };
        current = playClip(cfg, sess, { onEnd: finish, onFail: finish }, ENDING_SCENE_SEC[slot]);
        notifyEndingSongs();
        return true;
    }

    function stopEndingPreview() {
        if (lockedTrack !== "ending_preview") return;
        previewingSlot = null;
        stopBgm(true);
        notifyEndingSongs();
    }

    async function loadCustomFiles(files) {
        let count = 0;
        const list = Array.from(files || []);
        let db = null;
        try { db = await openAudioDb(); } catch (_) {}

        for (const file of list) {
            const id = `trk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const cleanTitle = file.name.replace(/\.[^/.]+$/, "");
            const blobUrl = URL.createObjectURL(file);
            customPlaylist.push({ id, title: cleanTitle, url: blobUrl, isCustom: true });
            count++;

            if (db) {
                try {
                    const buf = await file.arrayBuffer();
                    await new Promise((resolve, reject) => {
                        const tx = db.transaction(IDB_STORE, "readwrite");
                        tx.objectStore(IDB_STORE).put({
                            id,
                            title: cleanTitle,
                            type: file.type || "audio/mpeg",
                            data: buf,
                            addedAt: Date.now()
                        });
                        tx.oncomplete = resolve;
                        tx.onerror = () => reject(tx.error);
                    });
                } catch (_) {}
            }
        }

        if (count > 0) {
            if (customPlaylistEnabled && isCustomMood(currentMood) && !lockedTrack) {
                if (!current || !current.isFile) {
                    stopCurrent();
                    playCustomPlaylist(customPlaylistIdx, session);
                }
            }
            notifyPlaylist();
        }
        return count;
    }

    // SFX baru: Gerbang (game Number)
    function gatePass() {
        playTone(392, 0.09, "triangle", 0.09, 0);
        playTone(523, 0.09, "triangle", 0.09, 0.08);
        playTone(659, 0.16, "triangle", 0.1, 0.16);
    }
    function gateFail() {
        playTone(220, 0.16, "sawtooth", 0.08, 0);
        playTone(165, 0.2, "sawtooth", 0.08, 0.13);
        playTone(110, 0.34, "square", 0.07, 0.28);
    }
    function cashOut() {
        [784, 988, 1175, 1568].forEach((f, i) => playTone(f, 0.11, "square", 0.06, i * 0.07));
        playTone(1568, 0.3, "triangle", 0.07, 0.3);
    }
    function toggleTick(on) {
        playTone(on ? 880 : 520, 0.05, "triangle", 0.06, 0);
    }

    // HP (iOS/Android) memblokir suara sampai ada sentuhan pertama: buka kunci audio sekali saja
    function unlockAudioOnce() {
        try {
            getSfxCtx();
            if (bgmCtx && bgmCtx.state === "suspended") bgmCtx.resume().catch(() => {});
        } catch (_) {}
    }
    ["pointerdown", "touchend", "keydown"].forEach(ev => {
        window.addEventListener(ev, unlockAudioOnce, { once: true, passive: true });
    });

    function setSfxVolume(v) {
        const clamped = Math.max(0, Math.min(1, Number(v)));
        if (isNaN(clamped)) return;
        sfxVolume = clamped;
        try { localStorage.setItem(SFX_VOL_KEY, String(sfxVolume)); } catch (_) {}
    }

    return {
        click, spinTick, gatePass, gateFail, cashOut, toggleTick, win, lose, punch, knockDoor, thunder, chime,
        chessMove, chessCapture, chessCheck, pegHit,
        startMoodMusic, playFullTrack, stopBgm,
        loadCustomFiles,
        getPlaylistState,
        isCustomPlaylistEnabled: () => customPlaylistEnabled,
        setCustomPlaylistEnabled,
        playPlaylistTrack,
        nextPlaylistTrack,
        prevPlaylistTrack,
        removePlaylistTrack,
        clearPlaylist,
        isPaused: () => bgmPaused,
        setPaused,
        togglePause,
        isLocked: () => !!lockedTrack,
        isMuted: () => muted,
        setMuted,
        toggleMute() { setMuted(!muted); return muted; },
        getVolume: () => masterVolume,
        setVolume,
        getSfxVolume: () => sfxVolume,
        setSfxVolume,
        setPlaylistShuffle,
        setPlaylistLoopOne,
        ENDING_SCENE_SEC,
        setEndingSceneLength,
        getEndingSongs,
        setEndingSong,
        updateEndingSong,
        removeEndingSong,
        previewEndingSong,
        stopEndingPreview,
        onEndingSongsChange(cb) { endingListener = cb; },
        onTrackChange(cb) { trackListener = cb; },
        onPlaylistChange(cb) { playlistListener = cb; }
    };
})();
