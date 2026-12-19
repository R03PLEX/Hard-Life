// === KONSTANTA & STATE GLOBAL ===
const MAX_BET = 1000;
const AUTH_DB_KEY = "sim_keluarga_accounts_v5";
const DB_PREFIX = "sim_keluarga_save_v5_";
const BADGE_PREFIX = "sim_keluarga_badges_v5_";
const SICK_DEADLINE_MS = 90000;          // 1 menit 30 detik
const STOCK_REFRESH_MS = 300000;         // 5 menit
const MAX_CONCURRENT_SICK = 3;           // bisa 1 atau lebih anggota keluarga/hewan sakit
const ILLNESS_MIN_GAP_MS = 40000;        // 40 detik
const ILLNESS_MAX_GAP_MS = 100000;       // 1 menit 40 detik
const ILLNESS_CHANCE = 1.0;

// Laju penurunan kebutuhan diperlambat agar player tidak kewalahan
const HEALTH_DECAY_EVERY_TICKS = 6;      // Sehat turun 1% tiap 6 detik
const FUN_DECAY_EVERY_TICKS = 5;         // Senang turun 1% tiap 5 detik
const BOREDOM_RISE_EVERY_TICKS = 3;      // Bosan naik 1% tiap 3 detik

// Interval Debt Collector: 40 detik sampai 1 menit 40 detik
const DEBT_MIN_INTERVAL_MS = 40000;
const DEBT_MAX_INTERVAL_MS = 100000;

// Akses Dark-Web: utang $15.000
const DARKWEB_DEBT_THRESHOLD = -15000;

function randomIllnessGap() {
    return ILLNESS_MIN_GAP_MS + Math.floor(Math.random() * (ILLNESS_MAX_INTERVAL_MS_DIFF() + 1));
}
function ILLNESS_MAX_INTERVAL_MS_DIFF() {
    return ILLNESS_MAX_GAP_MS - ILLNESS_MIN_GAP_MS;
}

const isEn = () => (window.I18N ? window.I18N.isEn() : false);
const t = (key, vars) => (window.I18N ? window.I18N.t(key, vars) : key);

let currentUser = "";
let isGuestMode = false;
let balance = 50;
let playingTimeSec = 0;
let isPlaying = false;
let isDramaPlaying = false;
let isLoggedIn = false;
let currentDate = new Date(2026, 0, 1);

let familyHouseAssets = ["🏠 Rumah Utama"];
let selectedCharId = null;
let currentGiftFilter = "all";
let pendingCounterOffer = null;
let dwLang = window.I18N ? window.I18N.getLang() : "id";
let dwRolledPrices = {};
let dwLastReplyIdx = {};
let dwTargetStrikes = {};
let dwCancelledTargets = new Set();

// Cheat & Admin states
let cheatUnlimitedMoney = false;
let cheatUnlimitedDebt = false;
let preUnlimitedBalance = null;
let cheatImmortalFamily = false;
let cheatNoDebt = false;
let cheatAlwaysWin = false;
let cheatUnlucky = false;
let cheatTorBrowser = false;
let cheatSeeAllBadges = false;
// ===== PATCH NOTES =====
// Tambahkan catatan update di sini. Entri terbaru taruh paling atas. Contoh:
// { version: "v1.2.0 (Beta)", date: "19 Des 2026", notes: ["Fitur baru A", "Perbaikan B"] }
const PATCH_NOTES = [
    {
        version: "Update v1.1",
        date: "",
        notes: [
            "🚪 The Number game has been completely revamped! It's now a push-your-luck Gate Climb: pay to enter, pass gate after gate, and decide when to say \"Enough\" and cash out.",
            "🎵 Custom songs are more reliable than ever, with several bug fixes: playlists no longer stop on their own, and ending songs now fit the length of the ending scene.",
            "🔀 Playlist upgrade: new Shuffle and Loop (repeat one song) buttons.",
            "🔊 Added several new sound effects (SFX) for a more lively game.",
            "📱 Now available on mobile! Take your family anywhere."
        ]
    }
];

let adminUnlocked = false;
let cheatContinueAfterDeath = false; // Admin: lanjut main walau seluruh keluarga meninggal
let cheatNoScenes = false;           // Admin: lewati semua adegan sinematik
let luckMultiplier = 1.0;
let cheatKeyBuffer = "";

// Timer Pause-Aware
let nextIllnessAt = Date.now() + randomIllnessGap();
let statsTick = 0;
let lastFastTickAt = Date.now();
let lastRealSecondAt = Date.now();
let nextStockResetAt = Date.now() + STOCK_REFRESH_MS;
let debtScheduleTimer = null;
let debtRemainingMs = null;
let debtLastTickAt = null;

// Bossfight Debt Collector State
let playerHp = 100;
let playerMaxHp = 100;
let debtHp = 100;
let debtMaxHp = 100;
let debtAttackTimer = null;
let debtStatusTimer = null;
let activeDebtEnemy = null;
let playerBurnTicks = 0;
let playerPoisonTicks = 0;

let goodEndingTriggered = false;
let badEndingTriggered = false;

const globalBalanceEl = document.getElementById("globalBalance");
const globalDateEl = document.getElementById("globalDate");

// Sinkronisasi state agar bisa dibaca & diubah oleh mahjong.js dan plinko.js
Object.defineProperties(window, {
    balance: { get: () => balance, set: (v) => { balance = v; } },
    isLoggedIn: { get: () => isLoggedIn },
    isPlaying: { get: () => isPlaying, set: (v) => { isPlaying = !!v; } },
    luckMultiplier: { get: () => luckMultiplier },
    cheatAlwaysWin: { get: () => cheatAlwaysWin },
    cheatUnlucky: { get: () => cheatUnlucky },
    cheatUnlimitedMoney: { get: () => cheatUnlimitedMoney },
    cheatUnlimitedDebt: { get: () => cheatUnlimitedDebt }
});

function isGamePaused() {
    return isDramaPlaying
        || document.getElementById("debtModal").classList.contains("active")
        || document.getElementById("chessModal").classList.contains("active")
        || document.getElementById("optiChessModal").classList.contains("active");
}
window.isGamePaused = isGamePaused;

window.onGamePauseChanged = function () {
    syncDebtCollectorSchedule();
};

document.addEventListener("click", (e) => {
    if (e.target.closest("button")) {
        GameAudio.click();
    }
});

// === PENGATUR MUSIK & PENGATURAN ===
const musicBtn = document.getElementById("musicToggleBtn");
let lastTrackInfo = null;

function renderMusicPill() {
    const muted = GameAudio.isMuted();
    document.getElementById("musicIcon").textContent = muted ? "🔇" : "🎵";
    const trackText = muted ? t("music_off") : (lastTrackInfo ? lastTrackInfo.title : t("music_on"));
    document.getElementById("musicTitle").textContent = trackText;
    musicBtn.title = trackText;
    musicBtn.classList.toggle("muted", muted);
}

function renderPlaylistUI() {
    const st = GameAudio.getPlaylistState ? GameAudio.getPlaylistState() : { enabled: false, idx: 0, paused: false, tracks: [] };
    const toggleBtn = document.getElementById("customPlaylistToggleBtn");
    const nowEl = document.getElementById("customPlaylistNowPlaying");
    const countEl = document.getElementById("customAudioStatus");
    const pauseBtn = document.getElementById("customPlayPauseBtn");
    const prevBtn = document.getElementById("customPrevBtn");
    const nextBtn = document.getElementById("customNextBtn");
    const clearBtn = document.getElementById("customClearPlaylistBtn");
    const listEl = document.getElementById("customPlaylistList");

    if (toggleBtn) {
        toggleBtn.textContent = st.enabled ? "ON" : "OFF";
        toggleBtn.classList.toggle("on", st.enabled);
    }
    if (countEl) {
        countEl.textContent = t("settings_playlist_count", { count: st.tracks.length });
    }
    if (nowEl) {
        if (st.tracks.length === 0) {
            nowEl.textContent = t("settings_playlist_empty");
        } else {
            const cur = st.tracks[st.idx % st.tracks.length];
            nowEl.textContent = `🎵 ${cur ? cur.title : "-"}`;
        }
    }
    if (pauseBtn) {
        pauseBtn.textContent = st.paused ? t("settings_playlist_play") : t("settings_playlist_pause");
    }
    const shuffleBtn = document.getElementById("customShuffleBtn");
    const loopBtn = document.getElementById("customLoopBtn");
    if (shuffleBtn) { shuffleBtn.classList.toggle("on", !!st.shuffle); shuffleBtn.disabled = st.tracks.length === 0; }
    if (loopBtn) { loopBtn.classList.toggle("on", !!st.loopOne); loopBtn.disabled = st.tracks.length === 0; }
    if (prevBtn) prevBtn.disabled = st.tracks.length === 0;
    if (nextBtn) nextBtn.disabled = st.tracks.length === 0;
    if (clearBtn) clearBtn.disabled = st.tracks.length === 0;

    if (listEl) {
        if (st.tracks.length === 0) {
            listEl.innerHTML = "";
        } else {
            listEl.innerHTML = st.tracks.map((trk, idx) => {
                const isActive = idx === (st.idx % st.tracks.length);
                return `
                    <div class="playlist-track-item ${isActive ? "active" : ""}">
                        <button type="button" class="playlist-track-play" data-pl-idx="${idx}">${isActive ? "▶ " : ""}${idx + 1}. ${trk.title}</button>
                        <button type="button" class="playlist-track-del" data-pl-del="${trk.id}" title="Remove">✖</button>
                    </div>
                `;
            }).join("");
            listEl.querySelectorAll("[data-pl-idx]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const idx = parseInt(btn.dataset.plIdx, 10);
                    if (!GameAudio.isCustomPlaylistEnabled()) GameAudio.setCustomPlaylistEnabled(true);
                    GameAudio.playPlaylistTrack(idx);
                    renderPlaylistUI();
                });
            });
            listEl.querySelectorAll("[data-pl-del]").forEach(btn => {
                btn.addEventListener("click", () => {
                    GameAudio.removePlaylistTrack(btn.dataset.plDel);
                });
            });
        }
    }
}

function renderSettingsModalState() {
    const muted = GameAudio.isMuted();
    const volPct = Math.round(GameAudio.getVolume() * 100);
    const muteBtn = document.getElementById("settingsMuteBtn");
    const slider = document.getElementById("settingsVolumeSlider");
    const volVal = document.getElementById("settingsVolumeVal");

    if (muteBtn) {
        muteBtn.textContent = muted ? t("settings_music_off") : t("settings_music_on");
        muteBtn.style.background = muted ? "#c62828" : "#26a69a";
    }
    if (slider) slider.value = String(volPct);
    if (volVal) volVal.textContent = `${volPct}%`;
    const sfxPct = Math.round(GameAudio.getSfxVolume() * 100);
    const sfxSlider = document.getElementById("settingsSfxSlider");
    const sfxVal = document.getElementById("settingsSfxVal");
    if (sfxSlider) sfxSlider.value = String(sfxPct);
    if (sfxVal) sfxVal.textContent = `${sfxPct}%`;

    const lang = window.I18N ? window.I18N.getLang() : "id";
    document.getElementById("appLangIdBtn").classList.toggle("active", lang === "id");
    document.getElementById("appLangEnBtn").classList.toggle("active", lang === "en");
    document.querySelectorAll(".login-lang-btn").forEach(b => {
        b.classList.toggle("active", b.dataset.lang === lang);
    });

    const accName = document.getElementById("settingsAccountName");
    const accTime = document.getElementById("settingsPlayTime");
    if (accName) accName.textContent = isLoggedIn ? (isGuestMode ? "Guest" : currentUser) : "-";
    if (accTime) accTime.textContent = formatPlayTime(playingTimeSec);
    renderPlaylistUI();
    renderEndingSongsUI();
    const codeRow = document.getElementById("settingsCodeRow");
    if (codeRow) codeRow.classList.toggle("hidden", !(isLoggedIn && isGuestMode));
}

// === LAGU ENDING KUSTOM (Good / Bad / Debt) ===
const ENDING_SLOT_META = [
    { slot: "good", icon: "🌅", labelKey: "ending_slot_good" },
    { slot: "bad",  icon: "🪦", labelKey: "ending_slot_bad" },
    { slot: "debt", icon: "⛓️", labelKey: "ending_slot_debt" }
];

function fmtSec(n) {
    const v = Math.max(0, Number(n) || 0);
    const m = Math.floor(v / 60);
    const sec = (v - m * 60).toFixed(1).padStart(4, "0");
    return `${m}:${sec}`;
}

function renderEndingSongsUI() {
    const box = document.getElementById("endingSongsBox");
    if (!box || !GameAudio.getEndingSongs) return;
    // Jangan bangun ulang saat pengguna sedang mengetik di salah satu input
    if (box.contains(document.activeElement) && document.activeElement.tagName === "INPUT"
        && document.activeElement.type === "number") return;
    const st = GameAudio.getEndingSongs();

    box.innerHTML = ENDING_SLOT_META.map(({ slot, icon, labelKey }) => {
        const s = st[slot];
        const head = `<div class="ending-song-head"><span class="ending-song-name">${icon} ${t(labelKey)}</span>` +
            `<span class="ending-song-state">${s ? "🎵 " + s.title : t("ending_default_song")}</span></div>`;
        const pick = `<button type="button" class="custom-upload-btn ending-pick-btn" data-end-pick="${slot}">${s ? t("ending_replace_btn") : t("ending_pick_btn")}</button>`;
        if (!s) return `<div class="ending-song-card">${head}${pick}</div>`;
        const previewing = st.previewing === slot;
        const fitMsg = s.tooShort
            ? `⚠️ ${t("ending_too_short", { scene: s.scene, left: Math.max(0, s.duration - s.start).toFixed(1) })}`
            : `✅ ${t("ending_fit_ok", { scene: s.scene })}`;
        return `<div class="ending-song-card has-song">${head}
            <div class="ending-range-row">
                <label>${t("ending_start_lbl")}
                    <input type="number" class="ending-sec-input" data-end-start="${slot}" min="0" max="${Math.max(0, s.duration - 0.5).toFixed(1)}" step="0.5" value="${s.start}">
                </label>
                <label>${t("ending_scene_len_lbl")}
                    <input type="text" class="ending-sec-input" value="${s.scene}s (${fmtSec(s.start)} → ${fmtSec(s.end)})" readonly disabled>
                </label>
            </div>
            <div class="ending-range-hint">${t("ending_song_len", { total: fmtSec(s.duration) })}</div>
            <div class="ending-fit-hint ${s.tooShort ? "warn" : ""}">${fitMsg}</div>
            <div class="ending-btn-row">
                <button type="button" class="pl-ctrl-btn pl-main-ctrl" data-end-preview="${slot}">${previewing ? t("ending_stop_btn") : t("ending_preview_btn")}</button>
                <button type="button" class="pl-ctrl-btn" data-end-pick="${slot}">${t("ending_replace_btn")}</button>
                <button type="button" class="pl-ctrl-btn pl-clear-btn" data-end-del="${slot}">${t("ending_remove_btn")}</button>
            </div>
        </div>`;
    }).join("");

    box.querySelectorAll("[data-end-pick]").forEach(btn => btn.addEventListener("click", () => {
        const input = document.getElementById("endingSongFileInput");
        input.dataset.slot = btn.dataset.endPick;
        input.click();
    }));
    box.querySelectorAll("[data-end-start]").forEach(inp => inp.addEventListener("change", () => {
        GameAudio.updateEndingSong(inp.dataset.endStart, { start: inp.value });
    }));
    box.querySelectorAll("[data-end-preview]").forEach(btn => btn.addEventListener("click", () => {
        const slot = btn.dataset.endPreview;
        if (GameAudio.getEndingSongs().previewing === slot) {
            GameAudio.stopEndingPreview();
            refreshAudioMood();
        } else {
            GameAudio.previewEndingSong(slot, () => refreshAudioMood());
        }
    }));
    box.querySelectorAll("[data-end-del]").forEach(btn => btn.addEventListener("click", async () => {
        await GameAudio.removeEndingSong(btn.dataset.endDel);
        refreshAudioMood();
    }));
}

document.getElementById("endingSongFileInput").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    const slot = e.target.dataset.slot;
    e.target.value = "";
    if (!file || !slot) return;
    const res = await GameAudio.setEndingSong(slot, file);
    if (!res.ok) showToast("⚠️", t("ending_invalid_file"));
    renderEndingSongsUI();
});
if (GameAudio.onEndingSongsChange) {
    GameAudio.onEndingSongsChange(() => renderEndingSongsUI());
}

GameAudio.onTrackChange((info) => {
    lastTrackInfo = info;
    renderMusicPill();
});
if (GameAudio.onPlaylistChange) {
    GameAudio.onPlaylistChange(() => renderPlaylistUI());
}
musicBtn.addEventListener("click", () => {
    GameAudio.toggleMute();
    renderMusicPill();
    renderSettingsModalState();
});

document.getElementById("customAudioPickBtn").addEventListener("click", () => {
    document.getElementById("customAudioInput").click();
});
document.getElementById("customAudioInput").addEventListener("change", async (e) => {
    await GameAudio.loadCustomFiles(e.target.files);
    e.target.value = "";
    renderPlaylistUI();
});
document.getElementById("customPlaylistToggleBtn").addEventListener("click", () => {
    GameAudio.setCustomPlaylistEnabled(!GameAudio.isCustomPlaylistEnabled());
    renderPlaylistUI();
});
document.getElementById("customPrevBtn").addEventListener("click", () => {
    GameAudio.prevPlaylistTrack();
    renderPlaylistUI();
});
document.getElementById("customNextBtn").addEventListener("click", () => {
    GameAudio.nextPlaylistTrack();
    renderPlaylistUI();
});
document.getElementById("customShuffleBtn").addEventListener("click", () => {
    const on = GameAudio.setPlaylistShuffle(!GameAudio.getPlaylistState().shuffle);
    if (GameAudio.toggleTick) GameAudio.toggleTick(on);
    renderPlaylistUI();
});
document.getElementById("customLoopBtn").addEventListener("click", () => {
    const on = GameAudio.setPlaylistLoopOne(!GameAudio.getPlaylistState().loopOne);
    if (GameAudio.toggleTick) GameAudio.toggleTick(on);
    renderPlaylistUI();
});
document.getElementById("customPlayPauseBtn").addEventListener("click", () => {
    GameAudio.togglePause();
    renderPlaylistUI();
});
document.getElementById("customClearPlaylistBtn").addEventListener("click", () => {
    GameAudio.clearPlaylist();
});

document.getElementById("openSettingsBtn").addEventListener("click", () => {
    renderSettingsModalState();
    document.getElementById("settingsModal").classList.add("active");
});
function closeSettingsModal() {
    document.getElementById("settingsModal").classList.remove("active");
    // Hentikan pratinjau lagu ending bila masih diputar
    if (GameAudio.getEndingSongs && GameAudio.getEndingSongs().previewing) {
        GameAudio.stopEndingPreview();
        refreshAudioMood();
    }
}
document.getElementById("closeSettingsBtn").addEventListener("click", closeSettingsModal);
document.getElementById("settingsModal").addEventListener("click", (e) => {
    if (e.target.id === "settingsModal") closeSettingsModal();
});
document.getElementById("settingsMuteBtn").addEventListener("click", () => {
    GameAudio.toggleMute();
    renderMusicPill();
    renderSettingsModalState();
});
document.getElementById("settingsSfxSlider").addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10) / 100;
    GameAudio.setSfxVolume(val);
    document.getElementById("settingsSfxVal").textContent = `${Math.round(val * 100)}%`;
});
document.getElementById("settingsSfxSlider").addEventListener("change", () => {
    GameAudio.click(); // contoh bunyi efek saat slider dilepas
});
document.getElementById("settingsVolumeSlider").addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10) / 100;
    GameAudio.setVolume(val);
    document.getElementById("settingsVolumeVal").textContent = `${Math.round(val * 100)}%`;
});

function switchAppLanguage(lang) {
    if (!window.I18N) return;
    window.I18N.setLanguage(lang);
    dwLang = lang;
    document.getElementById("langIdBtn").classList.toggle("active", lang === "id");
    document.getElementById("langEnBtn").classList.toggle("active", lang === "en");
    renderMusicPill();
    renderSettingsModalState();
    renderBadgesUI();
    globalDateEl.textContent = formatDateID(currentDate);
    document.getElementById("hudPlayTimeBox").title = t("playing_time_title");
    if (document.getElementById("familyModal").classList.contains("active")) renderFamilyGrid();
    if (document.getElementById("petShopModal").classList.contains("active")) renderPetAdoptShop();
    if (selectedCharId) {
        updateCharDetailView();
        const m = familyMembers.find(x => x.id === selectedCharId);
        if (m && m.isPet) renderAnimalSuppliesCatalog();
        else renderGiftCatalog();
    }
    if (document.getElementById("darkWebModal").classList.contains("active")) populateDarkWebTargets();
    if (document.getElementById("adminModal").classList.contains("active")) renderAdminPanel();
}

document.getElementById("appLangIdBtn").addEventListener("click", () => switchAppLanguage("id"));
document.getElementById("appLangEnBtn").addEventListener("click", () => switchAppLanguage("en"));
document.querySelectorAll(".login-lang-btn").forEach(btn => {
    btn.addEventListener("click", () => switchAppLanguage(btn.dataset.lang));
});

function refreshAudioMood() {
    if (!isLoggedIn) {
        GameAudio.stopBgm(true);
        return;
    }
    if (document.getElementById("debtModal").classList.contains("active")) {
        GameAudio.startMoodMusic("boss");
        return;
    }
    if (document.getElementById("optiChessModal").classList.contains("active")) {
        GameAudio.startMoodMusic("optichess");
        return;
    }
    if (document.getElementById("chessModal").classList.contains("active")) {
        GameAudio.startMoodMusic("chess");
        return;
    }
    if (document.getElementById("darkWebModal").classList.contains("active")) {
        GameAudio.startMoodMusic("secret");
        return;
    }
    if (!isDramaPlaying) {
        GameAudio.startMoodMusic("chill");
    }
}
window.refreshAudioMood = refreshAudioMood;

// === WAKTU BERMAIN DUNIA NYATA ===
function formatPlayTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return [hrs, mins, secs].map(v => String(v).padStart(2, "0")).join(":");
}

function renderPlayTimeUI() {
    const txt = formatPlayTime(playingTimeSec);
    const el = document.getElementById("hudPlayTime");
    if (el && el.textContent !== txt) el.textContent = txt;
    const setEl = document.getElementById("settingsPlayTime");
    if (setEl && setEl.textContent !== txt) setEl.textContent = txt;
}

// === SISTEM BADGE (TERMASUK DI GUEST MODE, DENGAN PERINGATAN NON-INTRUSIF) ===
const BADGE_CATALOG = [
    {
        id: "first_spin",
        titleId: "🎰 Putaran Awal", titleEn: "🎰 First Spin",
        storyId: "Ayah pertama kali mencoba peruntungan di mesin slot demi menafkahi keluarga.",
        storyEn: "Dad tried his luck at the slot machine for the first time to provide for the family.",
        howId: "Tekan tombol Spin di permainan Slot minimal 1 kali.",
        howEn: "Spin the Slot machine at least once."
    },
    {
        id: "big_win",
        titleId: "💎 Menang Besar", titleEn: "💎 Big Win",
        storyId: "Keberuntungan berpihak padamu dengan kemenangan telak yang melegakan ekonomi rumah.",
        storyEn: "Fortune smiled upon you with a major win that brought relief to the household.",
        howId: "Menangkan hadiah besar di Slot (3 simbol sama), Mahjong, Plinko (4x+), Angka, atau Coin/Dice.",
        howEn: "Win a big payout in Slot, Mahjong, Plinko (4x+), Number Gate, or Coin/Dice."
    },
    {
        id: "jackpot_777",
        titleId: "7️⃣ Triple Seven", titleEn: "7️⃣ Triple Seven",
        storyId: "Tiga angka tujuh sejajar berkilau di layar slot — momen langka yang mengubah nasib seketika!",
        storyEn: "Three glowing sevens lined up across the reels — a rare moment of pure fortune!",
        howId: "Dapatkan kombinasi 7️⃣ 7️⃣ 7️⃣ pada permainan Slot.",
        howEn: "Land 7️⃣ 7️⃣ 7️⃣ on the Slot machine."
    },
    {
        id: "plinko_edge",
        titleId: "🎯 Tepi Keberuntungan", titleEn: "🎯 Edge of Fortune",
        storyId: "Bola Plinko memantul menembus rintangan tengah dan mendarat tepat di kantong tepi bernilai tinggi.",
        storyEn: "The Plinko ball defied the center pull and landed in a high-multiplier outer bucket.",
        howId: "Jatuhkan bola Plinko hingga masuk ke kantong 4x atau 18x.",
        howEn: "Land a Plinko ball inside a 4x or 18x edge pocket."
    },
    {
        id: "first_gift",
        titleId: "🎁 Hadiah Keluarga", titleEn: "🎁 Family Gift",
        storyId: "Bingkisan pertama dibeli untuk membawa senyum di tengah kerasnya kehidupan.",
        storyEn: "You bought your very first gift to bring a smile to someone at home.",
        howId: "Beli barang atau obat apa pun untuk anggota keluarga di Toko Keluarga.",
        howEn: "Buy any gift or medicine for a family member in the Family Shop."
    },
    {
        id: "collector_dup",
        titleId: "📦 Koleksi Ganda", titleEn: "📦 Double Collector",
        storyId: "Anggota keluarga sangat menyukai hadiah itu hingga mereka mengoleksinya lebih dari satu!",
        storyEn: "A family member loved a gift so much they now keep duplicates of it!",
        howId: "Berikan barang yang sama minimal 2 kali kepada satu anggota keluarga.",
        howEn: "Give the exact same item at least twice to one family member."
    },
    {
        id: "healer",
        titleId: "🩺 Penyembuh", titleEn: "🩺 Healer",
        storyId: "Tindakan cepat dengan obat yang tepat menyelamatkan orang tersayang dari ancaman penyakit.",
        storyEn: "Quick action with the right medicine saved your loved one from a dangerous illness.",
        howId: "Berikan obat yang tepat kepada anggota keluarga atau hewan yang sedang sakit.",
        howEn: "Give the matching medicine to cure a sick family member or pet."
    },
    {
        id: "survivor_depression",
        titleId: "🌈 Bangkit dari Gelap", titleEn: "🌈 Out of the Abyss",
        storyId: "Dengan kesabaran dan perhatian penuh kasih, kamu berhasil menarik anggota keluarga keluar dari jurang depresi.",
        storyEn: "Through patience and care, you pulled a loved one out of deep depression.",
        howId: "Pulihkan anggota keluarga yang mengalami status DEPRESI hingga kembali sehat dan bahagia.",
        howEn: "Recover a family member from DEPRESSION back to health and happiness."
    },
    {
        id: "pawn_house",
        titleId: "🏚️ Atap Tergadai", titleEn: "🏚️ Mortgaged Roof",
        storyId: "Terhimpit utang, Ayah terpaksa menggadaikan properti rumah demi menyambung napas.",
        storyEn: "Cornered by debt, Dad had to pawn the house just to keep going.",
        howId: "Gunakan tombol Gadaikan Rumah saat saldo berada di bawah -$100.",
        howEn: "Use the Pawn House button when your balance drops below -$100."
    },
    {
        id: "darkweb_entry",
        titleId: "🕶️ Akses Dark-Web", titleEn: "🕶️ Dark-Web Access",
        storyId: "Terdesak utang -$15.000, kamu membuka gerbang pasar gelap yang seharusnya tak pernah disentuh.",
        storyEn: "Pushed to -$15,000 in debt, you opened the forbidden gateway to the dark web.",
        howId: "Capai saldo -$15.000 atau lebih minus, lalu buka menu Dark-Web.",
        howEn: "Reach -$15,000 or deeper in debt, then open the Dark-Web market."
    },
    {
        id: "darkweb_deal",
        titleId: "🤝 Transaksi Gelap", titleEn: "🤝 Shady Deal",
        storyId: "Kesepakatan terlarang tercapai di balik bayangan demi menutup lubang utang.",
        storyEn: "A forbidden transaction was sealed in the shadows to pay off crushing debt.",
        howId: "Selesaikan satu penjualan sukses bersama broker di Dark-Web.",
        howEn: "Complete a successful sale with the broker on the Dark-Web."
    },
    {
        id: "debt_fighter",
        titleId: "🥊 Kalahkan Debt Collector", titleEn: "🥊 Beat the Debt Collector",
        storyId: "Penagih utang datang memaksa, namun Ayah berdiri tegak dan memukul mundur mereka.",
        storyEn: "A debt collector barged in, but Dad stood his ground and fought them off.",
        howId: "Menangkan pertarungan bossfight melawan Debt Collector saat saldo minus.",
        howEn: "Win a bossfight encounter against a Debt Collector while in debt."
    },
    {
        id: "titan_slayer",
        titleId: "🦍 Penakluk Titan Utang", titleEn: "🦍 Debt Titan Slayer",
        storyId: "Monster penagih utang terkuat bermutasi api dan racun pun berhasil ditumbangkan oleh keberanianmu!",
        storyEn: "Even the mutated Titan with fire and venom fell before your sheer determination!",
        howId: "Kalahkan Titan Utang Mutan (muncul saat utang mencapai -$35.000 atau lebih).",
        howEn: "Defeat the Mutated Debt Titan (spawns at -$35,000 or more debt)."
    },
    {
        id: "drowning_debt",
        titleId: "💀 Drowning in Debt", titleEn: "💀 Drowning in Debt",
        storyId: "Tubuh Ayah tak lagi sanggup menahan gempuran penagih utang; segalanya disita.",
        storyEn: "Dad could no longer withstand the collectors' assault; everything was seized.",
        howId: "Kalah dalam bossfight melawan Debt Collector.",
        howEn: "Lose a bossfight against the Debt Collector."
    },
    {
        id: "rename_member",
        titleId: "✏️ Ganti Nama", titleEn: "✏️ Identity Stamp",
        storyId: "Kamu memberikan nama panggilan spesial yang lebih akrab bagi anggota keluarga.",
        storyEn: "You gave a special, personal name to one of your family members.",
        howId: "Ganti nama salah satu anggota keluarga atau hewan melalui profilnya.",
        howEn: "Rename a family member or pet from their detail modal."
    },
    {
        id: "adopt_pet",
        titleId: "🐾 Adopsi Hewan", titleEn: "🐾 Pet Adopter",
        storyId: "Seekor sahabat berbulu baru resmi menjadi bagian hangat dari rumah ini.",
        storyEn: "A new furry companion officially became a cherished part of the home.",
        howId: "Adopsi hewan peliharaan di toko Adopsi Hewan.",
        howEn: "Adopt any pet from the Adopt Pet shop."
    },
    {
        id: "pet_lover",
        titleId: "🏡 Kebun Binatang Mini", titleEn: "🏡 Mini Sanctuary",
        storyId: "Rumah terasa makin ramai dan hidup dengan kehadiran banyak hewan peliharaan.",
        storyEn: "The house grew lively and joyful with a whole squad of pets running around.",
        howId: "Pelihara minimal 3 hewan peliharaan yang masih hidup secara bersamaan.",
        howEn: "Have at least 3 living pets in your family at the same time."
    },
    {
        id: "millionaire",
        titleId: "💰 Konglomerat Keluarga", titleEn: "💰 Family Tycoon",
        storyId: "Tabungan keluarga menembus angka fantastis — masa depan keluarga kini terjamin.",
        storyEn: "Family savings soared past $5,000 — securing a comfortable future for everyone.",
        howId: "Capai saldo uang minimal $5.000 secara sah tanpa cheat uang.",
        howEn: "Reach a balance of at least $5,000 legitimately."
    },
    {
        id: "chess_novice",
        titleId: "♟️ Murid Pembuka", titleEn: "♟️ Opening Student",
        storyId: "Langkah pembukaanmu berhasil menjebak Achilles Theonegan di papan 64 petak.",
        storyEn: "Your opening tactics outsmarted Achilles Theonegan across the 64 squares.",
        howId: "Skakmat Achilles Theonegan dalam permainan Catur (kode EXTRAMINIGAME).",
        howEn: "Checkmate Achilles Theonegan in Chess (code EXTRAMINIGAME)."
    },
    {
        id: "chess_tactician",
        titleId: "🐴 Ahli Taktik", titleEn: "🐴 Grand Tactician",
        storyId: "Fico Sosenzo maupun Lorenzo Hanoto tak mampu membendung kombinasi seranganmu!",
        storyEn: "Neither Fico Sosenzo nor Lorenzo Hanoto could stop your tactical combinations!",
        howId: "Kalahkan Fico Sosenzo atau Lorenzo Hanoto dalam permainan Catur (kode EXTRAMINIGAME).",
        howEn: "Defeat Fico Sosenzo or Lorenzo Hanoto in Chess (code EXTRAMINIGAME)."
    },
    {
        id: "chess_vincent",
        titleId: "👑 Penakluk Vincent Lee", titleEn: "👑 Conqueror of Vincent Lee",
        storyId: "Prestasi luar biasa! Kamu menundukkan Vincent Lee dalam duel catur yang sangat ketat.",
        storyEn: "An extraordinary feat! You conquered Vincent Lee in a fierce chess match.",
        howId: "Kalahkan Vincent Lee dalam permainan Catur (kode EXTRAMINIGAME).",
        howEn: "Defeat Vincent Lee in Chess (code EXTRAMINIGAME)."
    },
    {
        id: "optichess_slayer",
        titleId: "⚡ Penakluk Optimus Leonathan", titleEn: "⚡ Optimus Leonathan Slayer",
        storyId: "Mustahil menjadi nyata! Kamu mengalahkan sang master catur rahasia Optimus Leonathan di arena EXTRAMINIGAME.",
        storyEn: "The impossible became reality! You defeated the secret chess master Optimus Leonathan in EXTRAMINIGAME.",
        howId: "Skakmat Optimus Leonathan di arena catur rahasia (masukkan kode EXTRAMINIGAME).",
        howEn: "Checkmate Optimus Leonathan in the secret chess arena (enter code EXTRAMINIGAME)."
    },
    {
        id: "grad_18",
        titleId: "🎓 Anak Mandiri (18 Thn)", titleEn: "🎓 Independent Child (18)",
        storyId: "Salah satu anakmu tumbuh dewasa, meraih profesi impiannya, dan melangkah menuju hidup mandiri.",
        storyEn: "One of your children turned 18, earned a profession, and stepped out into independence.",
        howId: "Rawat seorang anak hingga mencapai usia 18 tahun.",
        howEn: "Raise any child until they reach age 18."
    },
    {
        id: "good_end",
        titleId: "🌅 Reunian Hangat", titleEn: "🌅 Warm Reunion",
        storyId: "Semua anak yang sukses kembali mengetuk pintu rumah untuk makan malam hangat bersama Ayah.",
        storyEn: "All your grown children knocked on the door to share a warm homecoming dinner with Dad.",
        howId: "Antarkan seluruh anak yang masih hidup mencapai usia 18 tahun dan capai Good Ending.",
        howEn: "Help all living children reach age 18 to trigger the Good Ending."
    }
];

function createDefaultBadges() {
    return BADGE_CATALOG.map(b => ({ id: b.id, unlocked: false }));
}
let badges = createDefaultBadges();

function getBadgeMeta(id) {
    return BADGE_CATALOG.find(b => b.id === id);
}
function getBadgeTitle(meta) {
    return isEn() ? meta.titleEn : meta.titleId;
}

function loadUserBadges(username) {
    badges = createDefaultBadges();
    if (!username || isGuestMode) {
        renderBadgesUI();
        return;
    }
    try {
        const saved = JSON.parse(localStorage.getItem(BADGE_PREFIX + username.toLowerCase()));
        if (Array.isArray(saved)) {
            badges.forEach(b => {
                const match = saved.find(s => s.id === b.id);
                if (match && match.unlocked) b.unlocked = true;
            });
        }
    } catch (_) {}
    renderBadgesUI();
}

function saveUserBadges() {
    if (!currentUser || isGuestMode) return;
    try {
        localStorage.setItem(BADGE_PREFIX + currentUser.toLowerCase(), JSON.stringify(badges));
    } catch (_) {}
}

// Badge sekarang juga terbuka di Guest Mode (hanya tidak disimpan permanen)
function unlockBadge(id) {
    const b = badges.find(item => item.id === id);
    if (!b || b.unlocked) return;
    b.unlocked = true;
    if (!isGuestMode) saveUserBadges();
    renderBadgesUI();

    const meta = getBadgeMeta(id);
    if (meta) showToast(t("badge_toast_title"), getBadgeTitle(meta));
}
window.unlockBadge = unlockBadge;

window.onChessWin = function (lv) {
    if (lv === "easy") unlockBadge("chess_novice");
    else if (lv === "normal" || lv === "hard") unlockBadge("chess_tactician");
    else if (lv === "extreme") unlockBadge("chess_vincent");
    else if (lv === "stockfish19") unlockBadge("optichess_slayer");
};

function showToast(title, name) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const item = document.createElement("div");
    item.className = "badge-toast";
    const tEl = document.createElement("div");
    tEl.className = "badge-toast-title";
    tEl.textContent = title;
    const nEl = document.createElement("div");
    nEl.className = "badge-toast-name";
    nEl.textContent = name;
    item.appendChild(tEl);
    item.appendChild(nEl);
    container.appendChild(item);

    while (container.children.length > 4) {
        container.removeChild(container.firstElementChild);
    }
    setTimeout(() => {
        if (item.parentNode === container) container.removeChild(item);
    }, 3800);
}

function openBadgeDetail(id) {
    const b = badges.find(item => item.id === id);
    const meta = getBadgeMeta(id);
    if (!b || !meta) return;

    if (!b.unlocked && !cheatSeeAllBadges) {
        showToast(t("badge_locked_toast_title"), t("badge_locked_toast_msg"));
        return;
    }

    document.getElementById("badgeDetailTitle").textContent = getBadgeTitle(meta);
    const statusEl = document.getElementById("badgeDetailStatus");
    if (b.unlocked) {
        statusEl.textContent = t("badge_detail_unlocked");
        statusEl.classList.remove("locked-prev");
    } else {
        statusEl.textContent = t("badge_detail_locked_preview");
        statusEl.classList.add("locked-prev");
    }
    document.getElementById("badgeDetailStory").textContent = isEn() ? meta.storyEn : meta.storyId;
    document.getElementById("badgeDetailHowTo").textContent = isEn() ? meta.howEn : meta.howId;
    document.getElementById("badgeDetailModal").classList.add("active");
}

document.getElementById("closeBadgeDetailBtn").addEventListener("click", () => {
    document.getElementById("badgeDetailModal").classList.remove("active");
});
document.getElementById("badgeDetailModal").addEventListener("click", (e) => {
    if (e.target.id === "badgeDetailModal") e.target.classList.remove("active");
});

function renderBadgesUI() {
    const listEl = document.getElementById("badgeList");
    const count = badges.filter(b => b.unlocked).length;
    document.getElementById("badgeCountText").textContent = `${count}/${badges.length}`;
    listEl.innerHTML = badges.map(b => {
        const meta = getBadgeMeta(b.id);
        const visibleTitle = (b.unlocked || cheatSeeAllBadges) ? getBadgeTitle(meta) : t("badge_locked");
        const cls = b.unlocked ? "unlocked" : (cheatSeeAllBadges ? "locked-preview" : "locked");
        return `<button type="button" class="badge-item ${cls}" data-badge-id="${b.id}"><strong>${visibleTitle}</strong></button>`;
    }).join("");

    listEl.querySelectorAll(".badge-item").forEach(btn => {
        btn.addEventListener("click", () => openBadgeDetail(btn.dataset.badgeId));
    });
}

document.getElementById("toggleBadgeBtn").addEventListener("click", () => {
    document.getElementById("badgeSidebar").classList.toggle("open");
});

// === EASTER EGG KEBERUNTUNGAN ===
function checkLuckEasterEgg(didWinBig = false) {
    if (!didWinBig || cheatUnlucky) return;
    const chance = luckMultiplier >= 5 ? 0.28 : (0.015 * luckMultiplier);
    if (Math.random() < chance) {
        const bonus = Math.round(500 * Math.max(1, luckMultiplier * 0.5));
        if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += bonus;
        showToast("🍀 GOLDEN CLOVER EASTER EGG!", `+$${bonus} Bonus!`);
        GameAudio.chime();
    }
}
window.checkLuckEasterEgg = checkLuckEasterEgg;

// === KODE RAHASIA & CHEAT ===
function triggerGoodEndingScene(isPreview = false) {
    if (!isPreview && goodEndingTriggered) return;
    if (!isPreview) {
        goodEndingTriggered = true;
        unlockBadge("good_end");
    }
    const children = familyMembers.filter(m => m.isChild);
    const aliveChildren = children.filter(c => !c.deceased);
    const kidsCount = Math.max(1, aliveChildren.length);
    const mama = familyMembers.find(m => m.id === "mama");
    const mamaAlive = mama ? !mama.deceased : true;
    const ratingHtml = calculateGoodEndingRating();
    const durationSec = isPreview ? 36 : 60;

    playAnimatedEnding({
        theme: "reunion",
        kidsCount,
        mamaAlive,
        badge: isEn() ? "GOOD ENDING • HOMECOMING" : "GOOD ENDING • KEPULANGAN HANGAT",
        title: isEn() ? "Homecoming & Family Feast" : "Kepulangan & Pesta Makan Bersama",
        durationSec,
        mood: "reunion",
        isEnding: true,
        isPreview,
        ratingHtml,
        setupFn: ({ caption }) => {
            caption.textContent = isEn()
                ? "[Father POV] Looking at the old family photo by the quiet night window..."
                : "[POV Ayah] Menatap foto keluarga di dekat jendela malam yang sunyi...";
        },
        tickFn: (sec, { caption }) => {
            const p = sec / durationSec;
            if (Math.abs(p - 0.17) < (1 / durationSec)) {
                GameAudio.knockDoor();
                caption.textContent = isEn()
                    ? "[Father POV] Knock... knock! Dad walks up and reaches for the door handle!"
                    : "[POV Ayah] Tok... tok! Ayah melangkah mendekati pintu dan meraih gagangnya!";
            } else if (Math.abs(p - 0.29) < (1 / durationSec)) {
                caption.textContent = isEn()
                    ? "[Father POV] You open the door—all your children rush inside smiling with gifts!"
                    : "[POV Ayah] Pintu terbuka—anak-anak berlari masuk tersenyum membawa bingkisan!";
            } else if (Math.abs(p - 0.45) < (1 / durationSec)) {
                caption.textContent = isEn()
                    ? "[Father POV] Everyone helps set steaming dishes and candles across the dining table..."
                    : "[POV Ayah] Semua membantu menata hidangan hangat dan lilin di atas meja makan...";
            } else if (Math.abs(p - 0.63) < (1 / durationSec)) {
                caption.textContent = isEn()
                    ? "[Father POV] Time for the Grand Family Feast! Everyone raises a toast to Dad!"
                    : "[POV Ayah] Pesta makan besar keluarga dimulai! Semua bersulang bersama Ayah!";
            } else if (Math.abs(p - 0.86) < (1 / durationSec)) {
                caption.textContent = isEn()
                    ? "[Father POV] Snap! A warm Polaroid keepsake of the family together again."
                    : "[POV Ayah] Cekrek! Foto kenangan hangat keluarga berkumpul kembali di rumah.";
            }
        }
    });
}

function triggerAllDeceasedBadEnding(isPreview = false) {
    if (!isPreview) badEndingTriggered = true;
    playAnimatedEnding({
        theme: "bad_ending",
        badge: "BAD ENDING",
        title: isEn() ? "The Entire Family Has Passed Away" : "Seluruh Keluarga Telah Tiada",
        durationSec: 20,
        mood: "bad_ending",
        isEnding: true,
        isPreview,
        continueAfter: !isPreview && cheatContinueAfterDeath,
        setupFn: ({ caption }) => {
            caption.textContent = isEn()
                ? "Under the pouring storm, every member of the family is gone..."
                : "Di bawah guyuran hujan badai, seluruh anggota keluarga telah tiada...";
        },
        tickFn: (sec, { caption }) => {
            if (sec === 9) {
                caption.textContent = isEn()
                    ? "[Father POV] Kneeling in the rain, Dad lays white lilies before four cold tombstones."
                    : "[POV Ayah] Berlutut di tengah hujan, Ayah meletakkan bunga di depan empat batu nisan.";
            } else if (sec === 15) {
                caption.textContent = isEn()
                    ? "[Father POV] Only the sound of rain remains in this empty world."
                    : "[POV Ayah] Hanya suara hujan yang tersisa di dunia yang kini sepi.";
            }
        }
    });
}

function triggerDrowningInDebtEnding(isPreview = false) {
    if (!isPreview) unlockBadge("drowning_debt");
    playAnimatedEnding({
        theme: "debt_ending",
        badge: "BAD ENDING • DROWNING IN DEBT",
        title: "Drowning in Debt",
        durationSec: 20,
        mood: "debt_ending",
        isEnding: true,
        isPreview,
        setupFn: ({ caption }) => {
            caption.textContent = isEn()
                ? "Dad fell to his knees against the relentless debt collectors..."
                : "Ayah jatuh berlutut kalah melawan gempuran debt collector...";
        },
        tickFn: (sec, { caption }) => {
            if (sec === 10) {
                caption.textContent = isEn()
                    ? "[Father POV] Looking up from the floor as collectors tower over your dropped house keys."
                    : "[POV Ayah] Menatap dari lantai saat para penagih menjulang di atas kunci rumahmu.";
            } else if (sec === 15) {
                caption.textContent = isEn()
                    ? "[Father POV] Red and blue sirens flash as everything slips away into debt."
                    : "[POV Ayah] Lampu sirine menyapu ruangan saat segalanya tenggelam dalam utang.";
            }
        }
    });
}

function getDebtCollectorEtaText() {
    if (document.getElementById("debtModal").classList.contains("active")) {
        return isEn() ? "Debt Collector is right here!" : "Debt Collector sedang menagih sekarang!";
    }
    if (cheatNoDebt) {
        return isEn() ? "Debt Collector is disabled (Immunity ON)." : "Debt Collector dinonaktifkan (Imun aktif).";
    }
    if (balance >= 0 && !cheatUnlimitedDebt) {
        return isEn() ? "No debt — Debt Collector will not spawn." : "Tidak ada utang — Debt Collector tidak datang.";
    }
    if (debtRemainingMs === null) {
        syncDebtCollectorSchedule();
    }
    const leftMs = isGamePaused()
        ? (debtRemainingMs || 0)
        : Math.max(0, (debtRemainingMs || 0) - (Date.now() - (debtLastTickAt || Date.now())));
    const leftSec = Math.ceil(leftMs / 1000);
    return isEn()
        ? `Debt Collector arrives in ${leftSec}s`
        : `Debt Collector tiba dalam ${leftSec} detik`;
}

function setUnlimitedMoneyMode(mode, forceOn = false) {
    if (mode === "money") {
        if (cheatUnlimitedMoney && !forceOn) {
            cheatUnlimitedMoney = false;
            balance = preUnlimitedBalance !== null ? preUnlimitedBalance : 50;
            preUnlimitedBalance = null;
        } else {
            if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) preUnlimitedBalance = balance;
            cheatUnlimitedDebt = false;
            cheatUnlimitedMoney = true;
            balance = 999999999;
        }
    } else if (mode === "debt") {
        if (cheatUnlimitedDebt && !forceOn) {
            cheatUnlimitedDebt = false;
            balance = preUnlimitedBalance !== null ? preUnlimitedBalance : 50;
            preUnlimitedBalance = null;
        } else {
            if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) preUnlimitedBalance = balance;
            cheatUnlimitedMoney = false;
            cheatUnlimitedDebt = true;
            balance = -999999999;
        }
    }
    updateBalanceUI();
    if (document.getElementById("adminModal").classList.contains("active")) renderAdminPanel();
}

// Semua kode rahasia HANYA berlaku di Guest Mode
const GUEST_CHEATS = {
    EXTRAMINIGAME() {
        openExtraMinigameChess();
    },
    DEBTCOLLECTORTIME() {
        showToast("⏳ DEBT COLLECTOR", getDebtCollectorEtaText());
    },
    J1K0LPPA8920S() {
        adminUnlocked = true;
        document.getElementById("openAdminBtn").classList.remove("hidden");
        openAdminPanel();
    },
    MONEYSOBIG() {
        setUnlimitedMoneyMode("money", true);
    },
    BROKEASHELL() {
        setUnlimitedMoneyMode("debt", true);
    },
    BADGEPLEASE() {
        badges.forEach(b => unlockBadge(b.id));
    },
    LETMESEETHEBADGE() {
        cheatSeeAllBadges = true;
        renderBadgesUI();
    },
    ILOVEFAMILY() {
        cheatImmortalFamily = true;
        familyMembers.forEach(m => {
            if (!m.deceased) {
                m.illness = null;
                m.sickStartedAt = null;
                m.sickElapsedPausedMs = 0;
                m.health = 100;
            }
        });
        updateSirenState();
        renderFamilyGrid();
    },
    ANTIDEBT() {
        cheatNoDebt = true;
        clearTimeout(debtScheduleTimer);
        debtScheduleTimer = null;
        document.getElementById("debtModal").classList.remove("active");
        stopDebtTimers();
        refreshAudioMood();
    },
    LUCKIESTMANALIVE() {
        cheatAlwaysWin = true;
        cheatUnlucky = false;
        luckMultiplier = 10;
        syncLuckSliderUI();
    },
    UNLUCKYLOL() {
        cheatUnlucky = true;
        cheatAlwaysWin = false;
        luckMultiplier = 0;
        syncLuckSliderUI();
    },
    TORBROWSER() {
        cheatTorBrowser = true;
        updateBalanceUI();
        renderAdminPanel();
        openDarkWebModal();
    },
    GOODENDINGPREVIEW() {
        triggerGoodEndingScene(true);
    },
    DEBTENDINGPREVIEW() {
        triggerDrowningInDebtEnding(true);
    },
    BADENDINGPREWVIEW() {
        triggerAllDeceasedBadEnding(true);
    },
    BADENDINGPREVIEW() {
        triggerAllDeceasedBadEnding(true);
    }
};

// Dipakai tombol "Pakai" di Pengaturan (HP tidak punya keyboard fisik untuk mengetik kode)
function applySecretCodeFromInput() {
    const input = document.getElementById("settingsCodeInput");
    const code = (input.value || "").trim().toUpperCase();
    if (!code) return;
    if (!isLoggedIn || !isGuestMode || !GUEST_CHEATS[code]) {
        showToast("🔑", t("settings_code_invalid"));
        return;
    }
    input.value = "";
    document.getElementById("settingsModal").classList.remove("active");
    GUEST_CHEATS[code]();
}
document.getElementById("settingsCodeBtn").addEventListener("click", applySecretCodeFromInput);
document.getElementById("settingsCodeInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); applySecretCodeFromInput(); }
});

document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (!isLoggedIn) return;
    if (!e.key || e.key.length !== 1) return;

    cheatKeyBuffer = (cheatKeyBuffer + e.key.toUpperCase()).slice(-32);

    if (!isGuestMode) return;
    const gCode = Object.keys(GUEST_CHEATS).find(c => cheatKeyBuffer.endsWith(c));
    if (!gCode) return;

    cheatKeyBuffer = "";
    GUEST_CHEATS[gCode]();
});

// === ADMIN PANEL ===
const SECRET_CODE_DIRECTORY = [
    {
        group: "guest",
        code: "EXTRAMINIGAME",
        descId: "Membuka arena Catur vs Bot (termasuk Optimus Leonathan)",
        descEn: "Opens Chess vs Bot arena (including Optimus Leonathan)"
    },
    {
        group: "guest",
        code: "DEBTCOLLECTORTIME",
        descId: "Melihat sisa waktu kedatangan Debt Collector",
        descEn: "Checks remaining time until Debt Collector arrives"
    },
    {
        group: "guest",
        code: "J1K0LPPA8920S",
        descId: "Membuka kunci dan menampilkan Admin Panel",
        descEn: "Unlocks and opens the Admin Panel"
    },
    {
        group: "guest",
        code: "MONEYSOBIG",
        descId: "Mengaktifkan Uang Unlimited ($∞)",
        descEn: "Enables Unlimited Money ($∞)"
    },
    {
        group: "guest",
        code: "BROKEASHELL",
        descId: "Mengaktifkan Minus Unlimited (-$∞)",
        descEn: "Enables Unlimited Minus (-$∞)"
    },
    {
        group: "guest",
        code: "BADGEPLEASE",
        descId: "Membuka semua badge pencapaian",
        descEn: "Unlocks all achievement badges"
    },
    {
        group: "guest",
        code: "LETMESEETHEBADGE",
        descId: "Melihat info semua badge yang masih terkunci",
        descEn: "Previews info of all locked badges"
    },
    {
        group: "guest",
        code: "ILOVEFAMILY",
        descId: "Keluarga kebal penyakit & kematian (Immortal)",
        descEn: "Family becomes immune to illness & death"
    },
    {
        group: "guest",
        code: "ANTIDEBT",
        descId: "Mematikan serangan Debt Collector",
        descEn: "Disables Debt Collector encounters"
    },
    {
        group: "guest",
        code: "LUCKIESTMANALIVE",
        descId: "Selalu menang & Luck Multiplier 10x",
        descEn: "Always win & 10x Luck Multiplier"
    },
    {
        group: "guest",
        code: "UNLUCKYLOL",
        descId: "Selalu sial & Luck Multiplier 0x",
        descEn: "Always unlucky & 0x Luck Multiplier"
    },
    {
        group: "guest",
        code: "TORBROWSER",
        descId: "Membuka akses Dark-Web kapan saja",
        descEn: "Opens Dark-Web market anytime"
    },
    {
        group: "guest",
        code: "GOODENDINGPREVIEW",
        descId: "Preview adegan Good Ending",
        descEn: "Previews the Good Ending scene"
    },
    {
        group: "guest",
        code: "DEBTENDINGPREVIEW",
        descId: "Preview adegan Debt Ending",
        descEn: "Previews the Debt Ending scene"
    },
    {
        group: "guest",
        code: "BADENDINGPREVIEW",
        descId: "Preview adegan Bad Ending",
        descEn: "Previews the Bad Ending scene"
    }
];

function renderAdminSecretCodes() {
    const listEl = document.getElementById("adminSecretCodesList");
    if (!listEl) return;
    const guest = SECRET_CODE_DIRECTORY.filter(c => c.group === "guest");
    const renderRows = (items) => items.map(c => `
        <div class="admin-code-row">
            <span class="admin-code-pill">${c.code}</span>
            <span class="admin-code-desc">${isEn() ? c.descEn : c.descId}</span>
        </div>
    `).join("");
    listEl.innerHTML = `
        <div class="admin-codes-group-title">${t("admin_codes_guest")}</div>
        ${renderRows(guest)}
    `;
}

function syncLuckSliderUI() {
    const slider = document.getElementById("adminLuckSlider");
    const label = document.getElementById("adminLuckVal");
    if (!slider || !label) return;
    slider.value = String(luckMultiplier);
    let desc = "Normal";
    if (luckMultiplier === 0) desc = isEn() ? "Cursed" : "Terkutuk";
    else if (luckMultiplier < 1) desc = isEn() ? "Unlucky" : "Sial";
    else if (luckMultiplier >= 8) desc = isEn() ? "Godlike" : "Dewa";
    else if (luckMultiplier >= 4) desc = isEn() ? "Blessed" : "Diberkati";
    else if (luckMultiplier > 1) desc = isEn() ? "Lucky" : "Beruntung";
    label.textContent = `${luckMultiplier.toFixed(2)}x (${desc})`;
}

const DISABILITY_LABELS_EN = {
    "Tangan Kanan": "Right Arm",
    "Tangan Kiri": "Left Arm",
    "Kaki Kanan": "Right Leg",
    "Kaki Kiri": "Left Leg",
    "Lutut Kanan": "Right Knee"
};

function renderAdminPanel() {
    const mSel = document.getElementById("adminMemberSelect");
    const dSel = document.getElementById("adminDisabilitySelect");
    const iSel = document.getElementById("adminIllnessSelect");
    if (!mSel) return;

    const prevM = mSel.value;
    mSel.innerHTML = familyMembers.map(m => {
        const tag = m.deceased ? `💀 ${t("admin_dead_tag")}` : (m.movedOut ? `🎓 ${t("admin_grad_tag")}` : `💚 ${t("admin_alive_tag")}`);
        return `<option value="${m.id}">${m.avatar} ${m.name} (${tag})</option>`;
    }).join("");
    if (prevM && familyMembers.some(m => m.id === prevM)) mSel.value = prevM;
    else if (familyMembers.length > 0) mSel.value = familyMembers[0].id;

    const parts = ["Tangan Kanan", "Tangan Kiri", "Kaki Kanan", "Kaki Kiri", "Lutut Kanan"];
    const prevD = dSel.value;
    dSel.innerHTML = parts.map(p => {
        const label = isEn() ? `${t("admin_disab_prefix")}: ${DISABILITY_LABELS_EN[p] || p}` : `${t("admin_disab_prefix")} ${p}`;
        return `<option value="${p}">${label}</option>`;
    }).join("");
    dSel.value = parts.includes(prevD) ? prevD : parts[0];

    const allIlls = [...illnesses, ...wrongMedSideEffects, ...animalIllnesses];
    const prevI = iSel.value;
    iSel.innerHTML = allIlls.map(i => {
        const illName = (isEn() && i.nameEn) ? i.nameEn : i.name;
        return `<option value="${i.id}">${illName}</option>`;
    }).join("");
    iSel.value = allIlls.some(i => i.id === prevI) ? prevI : allIlls[0].id;

    const seeBtn = document.getElementById("adminToggleSeeBadgesBtn");
    seeBtn.textContent = cheatSeeAllBadges ? t("admin_see_badges_on") : t("admin_see_badges_off");
    seeBtn.classList.toggle("is-on", cheatSeeAllBadges);

    const moneyBtn = document.getElementById("adminInfMoneyBtn");
    moneyBtn.textContent = cheatUnlimitedMoney ? t("admin_inf_money_on") : t("admin_inf_money_off");
    moneyBtn.classList.toggle("is-on", cheatUnlimitedMoney);

    const debtBtn = document.getElementById("adminInfDebtBtn");
    debtBtn.textContent = cheatUnlimitedDebt ? t("admin_inf_debt_on") : t("admin_inf_debt_off");
    debtBtn.classList.toggle("is-on-danger", cheatUnlimitedDebt);

    const noDebtBtn = document.getElementById("adminToggleNoDebtBtn");
    noDebtBtn.textContent = cheatNoDebt ? t("admin_no_debt_on") : t("admin_no_debt_off");
    noDebtBtn.classList.toggle("is-on", cheatNoDebt);

    const dwBtn = document.getElementById("adminOpenDarkWebBtn");
    if (dwBtn) {
        dwBtn.textContent = cheatTorBrowser ? t("admin_darkweb_on") : t("admin_darkweb_off");
        dwBtn.classList.toggle("is-on", cheatTorBrowser);
    }
    const contBtn = document.getElementById("adminToggleContinueBtn");
    if (contBtn) {
        contBtn.textContent = cheatContinueAfterDeath ? t("admin_continue_on") : t("admin_continue_off");
        contBtn.classList.toggle("is-on", cheatContinueAfterDeath);
    }
    const noScenesBtn = document.getElementById("adminToggleNoScenesBtn");
    if (noScenesBtn) {
        noScenesBtn.textContent = cheatNoScenes ? t("admin_noscenes_on") : t("admin_noscenes_off");
        noScenesBtn.classList.toggle("is-on", cheatNoScenes);
    }

    const codesPanel = document.getElementById("adminSecretCodesPanel");
    const showCodesBtn = document.getElementById("adminShowCodesBtn");
    if (codesPanel && showCodesBtn) {
        const isOpen = !codesPanel.classList.contains("hidden");
        showCodesBtn.textContent = isOpen ? t("admin_codes_hide") : t("admin_codes_btn");
        if (isOpen) renderAdminSecretCodes();
    }
    syncLuckSliderUI();
}

function openAdminPanel() {
    renderAdminPanel();
    document.getElementById("adminModal").classList.add("active");
}

document.getElementById("openAdminBtn").addEventListener("click", openAdminPanel);
document.getElementById("closeAdminBtn").addEventListener("click", () => {
    document.getElementById("adminModal").classList.remove("active");
});
document.getElementById("adminModal").addEventListener("click", (e) => {
    if (e.target.id === "adminModal") e.target.classList.remove("active");
});

document.getElementById("adminLuckSlider").addEventListener("input", (e) => {
    luckMultiplier = parseFloat(e.target.value);
    cheatAlwaysWin = luckMultiplier >= 10;
    cheatUnlucky = luckMultiplier === 0;
    syncLuckSliderUI();
});

document.getElementById("adminPrevGoodBtn").addEventListener("click", () => {
    document.getElementById("adminModal").classList.remove("active");
    triggerGoodEndingScene(true);
});
document.getElementById("adminPrevBadBtn").addEventListener("click", () => {
    document.getElementById("adminModal").classList.remove("active");
    triggerAllDeceasedBadEnding(true);
});
document.getElementById("adminPrevDebtBtn").addEventListener("click", () => {
    document.getElementById("adminModal").classList.remove("active");
    triggerDrowningInDebtEnding(true);
});

document.getElementById("adminKillMemberBtn").addEventListener("click", () => {
    const m = familyMembers.find(x => x.id === document.getElementById("adminMemberSelect").value);
    if (!m) return;
    const prevImmortal = cheatImmortalFamily;
    cheatImmortalFamily = false;
    killMemberWithReason(m, isEn() ? "Terminated via Admin Panel." : "Dimatikan melalui Admin Panel.");
    cheatImmortalFamily = prevImmortal;
    renderAdminPanel();
    refreshFamilyViews();
});

document.getElementById("adminReviveMemberBtn").addEventListener("click", () => {
    const m = familyMembers.find(x => x.id === document.getElementById("adminMemberSelect").value);
    if (!m) return;
    m.deceased = false;
    m.deathReason = "";
    m.health = 100;
    m.fun = 85;
    if (!m.isPet) { m.boredom = 10; m.love = 90; }
    m.illness = null;
    m.sickStartedAt = null;
    m.sickElapsedPausedMs = 0;
    m.depressed = false;
    m.lastReaction = isEn() ? "Back alive!" : "Hidup kembali!";
    badEndingTriggered = false;
    updateEndRunButton();
    updateSirenState();
    updateFamilyAlertBadge();
    renderAdminPanel();
    refreshFamilyViews();
});

document.getElementById("adminGiveDisabilityBtn").addEventListener("click", () => {
    const m = familyMembers.find(x => x.id === document.getElementById("adminMemberSelect").value);
    const part = document.getElementById("adminDisabilitySelect").value;
    if (!m || m.isPet || m.deceased) return;
    m.disabilities = m.disabilities || [];
    if (!m.disabilities.some(d => d.part === part)) {
        const partEn = DISABILITY_LABELS_EN[part] || part;
        m.disabilities.push({ part, label: isEn() ? `Injured ${partEn}` : `Cacat ${part}` });
    }
    m.lastReaction = isEn()
        ? `Suffered an injury on ${DISABILITY_LABELS_EN[part] || part}.`
        : `Mengalami cacat pada ${part}.`;
    refreshFamilyViews();
});

document.getElementById("adminGiveIllnessBtn").addEventListener("click", () => {
    const m = familyMembers.find(x => x.id === document.getElementById("adminMemberSelect").value);
    const illId = document.getElementById("adminIllnessSelect").value;
    const allIlls = [...illnesses, ...wrongMedSideEffects, ...animalIllnesses];
    const ill = allIlls.find(i => i.id === illId);
    if (!m || !ill || m.deceased) return;
    m.illness = ill;
    m.sickStartedAt = Date.now();
    m.sickElapsedPausedMs = 0;
    notifyMemberSick(m);
    updateFamilyAlertBadge();
    refreshFamilyViews();
});

document.getElementById("adminUnlockAllBadgesBtn").addEventListener("click", () => {
    badges.forEach(b => unlockBadge(b.id));
});
document.getElementById("adminToggleSeeBadgesBtn").addEventListener("click", () => {
    cheatSeeAllBadges = !cheatSeeAllBadges;
    renderBadgesUI();
    renderAdminPanel();
});
document.getElementById("adminInfMoneyBtn").addEventListener("click", () => {
    setUnlimitedMoneyMode("money");
});
document.getElementById("adminInfDebtBtn").addEventListener("click", () => {
    setUnlimitedMoneyMode("debt");
});
document.getElementById("adminOpenDarkWebBtn").addEventListener("click", () => {
    // Toggle: tampilkan / sembunyikan ikon Dark-Web di dock menu utama (tidak langsung membuka)
    cheatTorBrowser = !cheatTorBrowser;
    updateBalanceUI();
    if (!cheatTorBrowser && darkWebModal.classList.contains("active") && !canUseDarkWebNow()) {
        darkWebModal.classList.remove("active");
        refreshAudioMood();
    }
    renderAdminPanel();
});
document.getElementById("adminToggleNoDebtBtn").addEventListener("click", () => {
    cheatNoDebt = !cheatNoDebt;
    if (cheatNoDebt) {
        clearTimeout(debtScheduleTimer);
        debtScheduleTimer = null;
        document.getElementById("debtModal").classList.remove("active");
        stopDebtTimers();
        refreshAudioMood();
    } else {
        syncDebtCollectorSchedule();
    }
    renderAdminPanel();
});
document.getElementById("adminToggleContinueBtn").addEventListener("click", () => {
    cheatContinueAfterDeath = !cheatContinueAfterDeath;
    renderAdminPanel();
});
document.getElementById("adminToggleNoScenesBtn").addEventListener("click", () => {
    cheatNoScenes = !cheatNoScenes;
    renderAdminPanel();
});
document.getElementById("adminShowCodesBtn").addEventListener("click", () => {
    const panel = document.getElementById("adminSecretCodesPanel");
    if (!panel) return;
    panel.classList.toggle("hidden");
    renderAdminPanel();
});

// === PROFESI KELULUSAN USIA 18 ===
const professions = [
    { job: "Dokter", jobEn: "Doctor", outfit: "🩺", place: "rumah sakit kota", placeEn: "city hospital" },
    { job: "Pengacara", jobEn: "Lawyer", outfit: "⚖️", place: "kantor hukum", placeEn: "law firm" },
    { job: "Nelayan", jobEn: "Sailor", outfit: "⚓", place: "pesisir pelabuhan", placeEn: "harbor coast" },
    { job: "Arsitek", jobEn: "Architect", outfit: "📐", place: "studio desain", placeEn: "design studio" },
    { job: "Chef", jobEn: "Chef", outfit: "🍳", place: "restoran kota", placeEn: "city restaurant" },
    { job: "Insinyur", jobEn: "Engineer", outfit: "🛠️", place: "pusat teknologi", placeEn: "tech center" }
];

// === DATA KELUARGA ===
// Tanggal ulang tahun bawaan anak-anak (bulan 0-11, tanggal). Umur bertambah 1 tahun tiap tanggal ini.
const DEFAULT_BIRTHDAYS = {
    kakak_cewek: { m: 2, d: 14 },
    kakak_cowok: { m: 7, d: 27 },
    adik_cowok: { m: 10, d: 5 }
};

function ensureBirthdays(list) {
    list.forEach(m => {
        if (!m || !(m.isChild || m.isPet)) return;
        if (typeof m.birthMonth === "number" && typeof m.birthDay === "number") return;
        const def = DEFAULT_BIRTHDAYS[m.id];
        if (def) { m.birthMonth = def.m; m.birthDay = def.d; return; }
        m.birthMonth = Math.floor(Math.random() * 12);
        m.birthDay = 1 + Math.floor(Math.random() * 28);
    });
    return list;
}

function createInitialFamily() {
    return ensureBirthdays(createInitialFamilyRaw());
}

function createInitialFamilyRaw() {
    return [
        {
            id: "mama",
            name: "Sari",
            role: "Mama",
            roleEn: "Mom",
            isChild: false, isPet: false, renamedOnce: false, graduated: false, movedOut: false, profession: null,
            avatar: "👩🏻‍🍳", hobbyBadge: "🪴",
            trait: "Penyayang & teliti", traitEn: "Caring & meticulous",
            hobby: "Masak & berkebun", hobbyEn: "Cooking & gardening",
            likes: ["panci_presto", "bibit_anggrek", "mixer_kue", "smart_tv", "serum_wajah"],
            dislikes: ["konsol_game", "pedang_mainan", "mobil_rc", "skateboard"],
            fun: 82, boredom: 16, health: 92, love: 88,
            illness: null, sickStartedAt: null, sickElapsedPausedMs: 0,
            depressed: false, depressionStep: 0, deceased: false, deathReason: "",
            disabilities: [], bodyParts: ["Tangan Kanan", "Tangan Kiri", "Kaki Kanan", "Kaki Kiri"],
            inventory: {},
            bubblePool: [
                "Tanaman anggrek di teras mulai berbunga.",
                "Ayah, hari ini mau dimasakkan apa?",
                "Semoga keuangan keluarga kita tetap aman.",
                "Anak-anak tadi cerita serunya di sekolah."
            ],
            bubblePoolEn: [
                "The orchids on the porch are blooming.",
                "Honey, what would you like for dinner today?",
                "I hope our family finances stay safe.",
                "The kids shared fun stories from school today."
            ],
            bubbleIndex: 0, lastReaction: "Semoga hari ini lancar."
        },
        {
            id: "kakak_cewek",
            name: "Clara",
            role: "Kakak Perempuan (16 Thn)",
            roleEn: "Older Sister (16 yo)",
            age: 16,
            isChild: true, isPet: false, renamedOnce: false, graduated: false, movedOut: false, profession: null,
            avatar: "👩🏻‍🎨", hobbyBadge: "🎧",
            trait: "Kreatif & peka", traitEn: "Creative & perceptive",
            hobby: "Melukis & musik", hobbyEn: "Painting & music",
            likes: ["headphone_studio", "tablet_gambar", "kanvas_lukis", "kamera_instan", "smartphone_pro"],
            dislikes: ["bola_sepak", "robot_tempur", "pedang_mainan", "panci_presto"],
            fun: 78, boredom: 18, health: 92, love: 84,
            illness: null, sickStartedAt: null, sickElapsedPausedMs: 0,
            depressed: false, depressionStep: 0, deceased: false, deathReason: "",
            disabilities: [], bodyParts: ["Tangan Kanan", "Tangan Kiri", "Kaki Kiri"],
            inventory: {},
            bubblePool: [
                "Sketsa seni di sekolah tadi dipuji guru.",
                "Ayah, kapan kita jalan-jalan sore?",
                "Aku lagi coba bikin ilustrasi baru di kamar.",
                "Senang banget kalau Ayah meluangkan waktu."
            ],
            bubblePoolEn: [
                "My art sketch was praised by the teacher today.",
                "Dad, when can we go for an evening walk?",
                "I'm working on a new illustration in my room.",
                "I love it whenever Dad spends time with us."
            ],
            bubbleIndex: 0, lastReaction: "Halo Ayah!"
        },
        {
            id: "kakak_cowok",
            name: "Rafa",
            role: "Kakak Laki-laki (14 Thn)",
            roleEn: "Older Brother (14 yo)",
            age: 14,
            isChild: true, isPet: false, renamedOnce: false, graduated: false, movedOut: false, profession: null,
            avatar: "🧑🏻‍💻", hobbyBadge: "⚽",
            trait: "Energik & sportif", traitEn: "Energetic & sporty",
            hobby: "Futsal & game", hobbyEn: "Futsal & gaming",
            likes: ["bola_sepak", "konsol_game", "skateboard", "smartwatch_sport", "headphone_studio"],
            dislikes: ["boneka_beruang", "bibit_anggrek", "masak_masakan", "serum_wajah"],
            fun: 76, boredom: 20, health: 90, love: 82,
            illness: null, sickStartedAt: null, sickElapsedPausedMs: 0,
            depressed: false, depressionStep: 0, deceased: false, deathReason: "",
            disabilities: [], bodyParts: ["Lutut Kanan", "Kaki Kiri", "Tangan Kanan"],
            inventory: {},
            bubblePool: [
                "Tadi di sekolah ada latihan futsal seru.",
                "Ayah, kapan kita tanding futsal bareng?",
                "Nilai ulangan matematikaku lumayan bagus!",
                "Ayah kelihatan keren kalau lagi tenang."
            ],
            bubblePoolEn: [
                "Had an awesome futsal practice at school today.",
                "Dad, when are we playing a match together?",
                "My math quiz score turned out pretty good!",
                "Dad looks super cool when he stays calm."
            ],
            bubbleIndex: 0, lastReaction: "Siap Ayah!"
        },
        {
            id: "adik_cowok",
            name: "Bima",
            role: "Adik Laki-laki (7 Thn)",
            roleEn: "Younger Brother (7 yo)",
            age: 7,
            isChild: true, isPet: false, renamedOnce: false, graduated: false, movedOut: false, profession: null,
            avatar: "🧒🏻", hobbyBadge: "🚀",
            trait: "Ceria & manja", traitEn: "Cheerful & affectionate",
            hobby: "Merakit mainan", hobbyEn: "Building toys",
            likes: ["robot_tempur", "lego_roket", "mobil_rc", "boneka_beruang", "pedang_mainan"],
            dislikes: ["bibit_anggrek", "panci_presto", "serum_wajah", "kanvas_lukis"],
            fun: 84, boredom: 14, health: 90, love: 92,
            illness: null, sickStartedAt: null, sickElapsedPausedMs: 0,
            depressed: false, depressionStep: 0, deceased: false, deathReason: "",
            disabilities: [], bodyParts: ["Kaki Kanan", "Kaki Kiri", "Tangan Kanan"],
            inventory: {},
            bubblePool: [
                "Tadi di kelas Bima gambar roket besar!",
                "Ayah, nanti malam bacakan cerita ya?",
                "Bima paling suka kalau Ayah di rumah.",
                "Lihat deh, robot rakitan Bima hampir jadi!"
            ],
            bubblePoolEn: [
                "I drew a huge rocket in class today!",
                "Dad, can you read me a bedtime story tonight?",
                "I'm happiest whenever Dad is home.",
                "Look! My toy robot build is almost done!"
            ],
            bubbleIndex: 0, lastReaction: "Ayah, ayo main!"
        }
    ];
}

let familyMembers = createInitialFamily();

setInterval(() => {
    if (!isLoggedIn || isGamePaused()) return;
    familyMembers.forEach(m => {
        if (!m.deceased && !m.movedOut && Array.isArray(m.bubblePool) && m.bubblePool.length > 0) {
            m.bubbleIndex = (m.bubbleIndex + 1) % m.bubblePool.length;
        }
    });
    if (document.getElementById("familyModal").classList.contains("active")) {
        renderFamilyGrid();
    }
}, 10000);

// === ADOPSI HEWAN ===
const petAdoptCatalog = [
    { id: "pet_dog", name: "Anjing Golden", nameEn: "Golden Retriever", avatar: "🐕", price: 60, maxAge: 13 },
    { id: "pet_cat", name: "Kucing Calico", nameEn: "Calico Cat", avatar: "🐈", price: 55, maxAge: 15 },
    { id: "pet_rabbit", name: "Kelinci Putih", nameEn: "White Rabbit", avatar: "🐇", price: 45, maxAge: 9 },
    { id: "pet_owl", name: "Burung Hantu", nameEn: "Barn Owl", avatar: "🦉", price: 75, maxAge: 12 }
];

const animalIllnesses = [
    { id: "parvo_distemper", name: "Parvovirus / Distemper", requiredMed: "vet_antiviral", medName: "Antiviral Vet" },
    { id: "scabies_mites", name: "Scabies & Tungau", requiredMed: "vet_antiparasite", medName: "Salep Tungau Vet" },
    { id: "snuffles_flu", name: "Flu Hewan (Snuffles)", requiredMed: "vet_respi", medName: "Tetes Flu Hewan" }
];

function createInitialPetSupplies() {
    return [
        { id: "vet_antiviral", name: "💉 Antiviral Vet", type: "obat_hewan", cures: "parvo_distemper", price: 22, stock: 5, defaultStock: 5, desc: "Obat Parvovirus/Distemper.", descEn: "Parvovirus/Distemper cure." },
        { id: "vet_antiparasite", name: "🧴 Salep Tungau Vet", type: "obat_hewan", cures: "scabies_mites", price: 18, stock: 6, defaultStock: 6, desc: "Obat Scabies & Tungau.", descEn: "Scabies & Mites ointment." },
        { id: "vet_respi", name: "💧 Tetes Flu Hewan", type: "obat_hewan", cures: "snuffles_flu", price: 16, stock: 6, defaultStock: 6, desc: "Obat Flu Hewan.", descEn: "Pet Snuffles drops." },
        { id: "pet_ball", name: "🎾 Bola Karet Hewan", type: "mainan_hewan", price: 14, stock: 5, defaultStock: 5, desc: "+22% Senang hewan.", descEn: "+22% Pet Happiness." },
        { id: "pet_scratch", name: "🧶 Tiang Garuk & Bulu", type: "mainan_hewan", price: 24, stock: 4, defaultStock: 4, desc: "+28% Senang hewan.", descEn: "+28% Pet Happiness." },
        { id: "pet_treat", name: "🦴 Snack Vitamin Hewan", type: "mainan_hewan", price: 15, stock: 7, defaultStock: 7, desc: "+15% Sehat & +15% Senang.", descEn: "+15% Health & +15% Happy." }
    ];
}

let petSuppliesCatalog = createInitialPetSupplies();

// === PENYAKIT MANUSIA & EFEK SALAH OBAT ===
const illnesses = [
    { id: "demam", name: "Demam Tinggi", nameEn: "High Fever", requiredMed: "thermofix", medName: "Thermofix Syrup" },
    { id: "migrain", name: "Migrain Berat", nameEn: "Severe Migraine", requiredMed: "neurocalm", medName: "NeuroCalm Tablet" },
    { id: "nyeri_otot", name: "Nyeri Otot", nameEn: "Muscle Ache", requiredMed: "flexorelief", medName: "FlexoRelief Gel" },
    { id: "maag", name: "Infeksi Lambung", nameEn: "Gastric Infection", requiredMed: "gastroshield", medName: "GastroShield Cair" },
    { id: "batuk_flu", name: "Flu Berat", nameEn: "Severe Flu", requiredMed: "respiclear", medName: "RespiClear Lozenges" }
];

const wrongMedSideEffects = [
    { id: "mual_akut", name: "Keracunan Salah Obat", nameEn: "Wrong-Med Poisoning", requiredMed: "gastroshield", medName: "GastroShield Cair" },
    { id: "ruam_kulit", name: "Alergi Obat Akut", nameEn: "Acute Med Allergy", requiredMed: "flexorelief", medName: "FlexoRelief Gel" }
];

// === KATALOG BARANG MANUSIA ===
function createInitialFamilyCatalog() {
    return [
        { id: "thermofix", name: "💊 Thermofix Syrup", category: "obat", basePrice: 15, price: 15, stock: 8, defaultStock: 8, desc: "Obat Demam.", descEn: "Fever medicine.", cures: "demam", healthBoost: 30, funBoost: 4, loveBoost: 8 },
        { id: "neurocalm", name: "💊 NeuroCalm Tablet", category: "obat", basePrice: 18, price: 18, stock: 8, defaultStock: 8, desc: "Obat Migrain.", descEn: "Migraine tablets.", cures: "migrain", healthBoost: 30, funBoost: 4, loveBoost: 8 },
        { id: "flexorelief", name: "🧴 FlexoRelief Gel", category: "obat", basePrice: 16, price: 16, stock: 8, defaultStock: 8, desc: "Obat Nyeri Otot.", descEn: "Muscle relief gel.", cures: "nyeri_otot", healthBoost: 30, funBoost: 4, loveBoost: 8 },
        { id: "gastroshield", name: "🧪 GastroShield Cair", category: "obat", basePrice: 15, price: 15, stock: 8, defaultStock: 8, desc: "Obat Lambung.", descEn: "Stomach relief.", cures: "maag", healthBoost: 30, funBoost: 4, loveBoost: 8 },
        { id: "respiclear", name: "🍬 RespiClear Lozenges", category: "obat", basePrice: 14, price: 14, stock: 8, defaultStock: 8, desc: "Obat Flu.", descEn: "Flu lozenges.", cures: "batuk_flu", healthBoost: 30, funBoost: 4, loveBoost: 8 },
        { id: "medikit_pro", name: "🧰 P3K Lengkap", category: "obat", basePrice: 45, price: 45, stock: 3, defaultStock: 3, desc: "Obat semua penyakit.", descEn: "Cures any illness.", cures: "ALL", healthBoost: 40, funBoost: 8, loveBoost: 12 },

        { id: "robot_tempur", name: "🤖 Robot Tempur", category: "mainan", basePrice: 25, price: 25, stock: 4, defaultStock: 4, desc: "Mainan robot.", descEn: "Battle robot toy.", healthBoost: 0, funBoost: 18, loveBoost: 10 },
        { id: "lego_roket", name: "🚀 Balok Roket", category: "mainan", basePrice: 30, price: 30, stock: 5, defaultStock: 5, desc: "Balok rakit.", descEn: "Rocket brick set.", healthBoost: 0, funBoost: 20, loveBoost: 12 },
        { id: "mobil_rc", name: "🏎️ Mobil RC", category: "mainan", basePrice: 28, price: 28, stock: 5, defaultStock: 5, desc: "Mobil remote.", descEn: "RC racing car.", healthBoost: 0, funBoost: 18, loveBoost: 10 },
        { id: "boneka_beruang", name: "🧸 Boneka Beruang", category: "mainan", basePrice: 20, price: 20, stock: 6, defaultStock: 6, desc: "Boneka lembut.", descEn: "Plush teddy bear.", healthBoost: 2, funBoost: 15, loveBoost: 10 },
        { id: "pedang_mainan", name: "🗡️ Pedang LED", category: "mainan", basePrice: 18, price: 18, stock: 6, defaultStock: 6, desc: "Pedang cahaya.", descEn: "Glowing LED sword.", healthBoost: 0, funBoost: 14, loveBoost: 8 },
        { id: "masak_masakan", name: "🍳 Dapur Mini", category: "mainan", basePrice: 22, price: 22, stock: 5, defaultStock: 5, desc: "Set masak mini.", descEn: "Mini kitchen set.", healthBoost: 0, funBoost: 15, loveBoost: 9 },

        { id: "headphone_studio", name: "🎧 Headphone Studio", category: "elektronik", basePrice: 45, price: 45, stock: 3, defaultStock: 3, desc: "Audio jernih.", descEn: "Crisp studio audio.", healthBoost: 0, funBoost: 22, loveBoost: 12 },
        { id: "tablet_gambar", name: "📱 Tablet Gambar", category: "elektronik", basePrice: 85, price: 85, stock: 2, defaultStock: 2, desc: "Tablet ilustrasi.", descEn: "Drawing tablet.", healthBoost: 0, funBoost: 26, loveBoost: 15 },
        { id: "konsol_game", name: "🎮 Konsol Game", category: "elektronik", basePrice: 90, price: 90, stock: 2, defaultStock: 2, desc: "Konsol genggam.", descEn: "Handheld console.", healthBoost: 0, funBoost: 28, loveBoost: 15 },
        { id: "smartwatch_sport", name: "⌚ Smartwatch", category: "elektronik", basePrice: 55, price: 55, stock: 4, defaultStock: 4, desc: "Jam olahraga.", descEn: "Fitness smartwatch.", healthBoost: 6, funBoost: 18, loveBoost: 12 },
        { id: "kamera_instan", name: "📷 Kamera Instan", category: "elektronik", basePrice: 50, price: 50, stock: 4, defaultStock: 4, desc: "Kamera instan.", descEn: "Instant camera.", healthBoost: 0, funBoost: 20, loveBoost: 12 },
        { id: "smartphone_pro", name: "📲 Smartphone Pro", category: "elektronik", basePrice: 120, price: 120, stock: 2, defaultStock: 2, desc: "Ponsel kamera.", descEn: "Flagship phone.", healthBoost: 0, funBoost: 30, loveBoost: 18 },
        { id: "smart_tv", name: "📺 Smart TV", category: "elektronik", basePrice: 150, price: 150, stock: 2, defaultStock: 2, desc: "TV keluarga.", descEn: "Family Smart TV.", healthBoost: 0, funBoost: 30, loveBoost: 20 },
        { id: "mixer_kue", name: "🥣 Mixer Kue", category: "elektronik", basePrice: 65, price: 65, stock: 3, defaultStock: 3, desc: "Mixer dapur.", descEn: "Kitchen cake mixer.", healthBoost: 0, funBoost: 22, loveBoost: 14 },

        { id: "panci_presto", name: "🍲 Panci Presto", category: "hobi", basePrice: 40, price: 40, stock: 4, defaultStock: 4, desc: "Panci masak.", descEn: "Pressure cooker.", healthBoost: 8, funBoost: 20, loveBoost: 14 },
        { id: "bibit_anggrek", name: "🪴 Bibit Anggrek", category: "hobi", basePrice: 22, price: 22, stock: 6, defaultStock: 6, desc: "Tanaman hias.", descEn: "Orchid seedlings.", healthBoost: 4, funBoost: 18, loveBoost: 12 },
        { id: "kanvas_lukis", name: "🎨 Cat & Kanvas", category: "hobi", basePrice: 26, price: 26, stock: 5, defaultStock: 5, desc: "Set melukis.", descEn: "Paint & canvas set.", healthBoost: 0, funBoost: 20, loveBoost: 12 },
        { id: "bola_sepak", name: "⚽ Bola Futsal", category: "hobi", basePrice: 38, price: 38, stock: 5, defaultStock: 5, desc: "Bola futsal.", descEn: "Futsal ball.", healthBoost: 10, funBoost: 20, loveBoost: 14 },
        { id: "skateboard", name: "🛹 Skateboard", category: "hobi", basePrice: 48, price: 48, stock: 3, defaultStock: 3, desc: "Papan luncur.", descEn: "Pro skateboard.", healthBoost: 6, funBoost: 22, loveBoost: 12 },
        { id: "serum_wajah", name: "✨ Skincare", category: "hobi", basePrice: 35, price: 35, stock: 5, defaultStock: 5, desc: "Perawatan kulit.", descEn: "Skincare serum.", healthBoost: 4, funBoost: 18, loveBoost: 12 },

        { id: "aset_kavling", name: "🏡 Kavling Kebun", category: "rumah", basePrice: 400, price: 400, stock: 2, defaultStock: 2, desc: "Aset kebun.", descEn: "Garden land plot.", healthBoost: 5, funBoost: 15, loveBoost: 18 },
        { id: "aset_villa", name: "🏘️ Rumah Liburan", category: "rumah", basePrice: 900, price: 900, stock: 1, defaultStock: 1, desc: "Aset properti.", descEn: "Vacation villa asset.", healthBoost: 8, funBoost: 22, loveBoost: 22 }
    ];
}

let familyCatalog = createInitialFamilyCatalog();

function resetAllShopStocks() {
    familyCatalog.forEach(c => { c.stock = c.defaultStock; });
    petSuppliesCatalog.forEach(p => { p.stock = p.defaultStock; });
    if (selectedCharId) {
        const m = familyMembers.find(item => item.id === selectedCharId);
        if (m && m.isPet) renderAnimalSuppliesCatalog();
        else renderGiftCatalog();
    }
    saveGameProgress();
}

function refreshShopResetCountdowns() {
    const leftSec = Math.max(0, Math.ceil((nextStockResetAt - Date.now()) / 1000));
    const mm = String(Math.floor(leftSec / 60)).padStart(2, "0");
    const ss = String(leftSec % 60).padStart(2, "0");
    const label = `${t("shop_reset_in")} ${mm}:${ss}`;
    const hEl = document.getElementById("humanShopResetTimer");
    const aEl = document.getElementById("animalShopResetTimer");
    if (hEl && hEl.textContent !== label) hEl.textContent = label;
    if (aEl && aEl.textContent !== label) aEl.textContent = label;
}

// === SISTEM SIGN UP, LOGIN, GUEST MODE & LOGOUT ===
function getAccountsMap() {
    try { return JSON.parse(localStorage.getItem(AUTH_DB_KEY)) || {}; }
    catch (_) { return {}; }
}

function saveAccountsMap(map) {
    try { localStorage.setItem(AUTH_DB_KEY, JSON.stringify(map)); } catch (_) {}
}

function refreshAuthButtonsState() {
    const accounts = getAccountsMap();
    const inputName = document.getElementById("authUsername").value.trim().toLowerCase();
    const anyAccountExists = Object.keys(accounts).length > 0;
    const targetAccountExists = inputName ? !!accounts[inputName] : anyAccountExists;
    document.getElementById("loginLoadBtn").disabled = !targetAccountExists;
}

function resetCheats() {
    cheatUnlimitedMoney = false;
    cheatUnlimitedDebt = false;
    preUnlimitedBalance = null;
    cheatImmortalFamily = false;
    cheatNoDebt = false;
    cheatAlwaysWin = false;
    cheatUnlucky = false;
    cheatTorBrowser = false;
    cheatSeeAllBadges = false;
    adminUnlocked = false;
    luckMultiplier = 1.0;
    cheatKeyBuffer = "";
    const adminBtn = document.getElementById("openAdminBtn");
    if (adminBtn) adminBtn.classList.add("hidden");
    syncLuckSliderUI();
}

function enterSession(displayName, guestFlag, loadSavedFlag) {
    currentUser = displayName;
    isGuestMode = guestFlag;
    isLoggedIn = true;
    playingTimeSec = 0;
    lastRealSecondAt = Date.now();
    resetCheats();
    loadUserBadges(guestFlag ? "" : displayName);

    document.getElementById("hudUser").textContent = guestFlag ? "Guest" : currentUser;
    document.getElementById("guestWarnPill").classList.toggle("hidden", !guestFlag);
    document.getElementById("guestModeTopBtn").classList.add("hidden");
    document.getElementById("loginOverlay").classList.remove("active");
    document.getElementById("authPassword").value = "";

    const loaded = (!guestFlag && loadSavedFlag) ? loadGameProgress(currentUser) : false;
    if (!loaded) {
        resetGameForPlayAgain();
    } else {
        globalDateEl.textContent = formatDateID(currentDate);
        updateBalanceUI();
        updateSirenState();
        updateEndRunButton();
    }
    renderPlayTimeUI();
    renderSettingsModalState();
    refreshAudioMood();
}

document.getElementById("guestModeTopBtn").addEventListener("click", () => {
    enterSession("Guest", true, false);
});

document.getElementById("tabLoginBtn").addEventListener("click", () => {
    document.getElementById("tabLoginBtn").classList.add("active");
    document.getElementById("tabSignupBtn").classList.remove("active");
    document.getElementById("authHeading").textContent = t("auth_login_heading");
    document.getElementById("loginActionGroup").classList.remove("hidden");
    document.getElementById("signupActionGroup").classList.add("hidden");
    document.getElementById("loginStatus").textContent = "";
    refreshAuthButtonsState();
});

document.getElementById("tabSignupBtn").addEventListener("click", () => {
    document.getElementById("tabSignupBtn").classList.add("active");
    document.getElementById("tabLoginBtn").classList.remove("active");
    document.getElementById("authHeading").textContent = t("auth_signup_heading");
    document.getElementById("loginActionGroup").classList.add("hidden");
    document.getElementById("signupActionGroup").classList.remove("hidden");
    document.getElementById("loginStatus").textContent = "";
});

document.getElementById("authUsername").addEventListener("input", refreshAuthButtonsState);

document.getElementById("signupSubmitBtn").addEventListener("click", () => {
    const rawName = document.getElementById("authUsername").value.trim();
    const pass = document.getElementById("authPassword").value;
    if (!rawName || !pass) {
        document.getElementById("loginStatus").textContent = t("auth_need_both");
        return;
    }
    const key = rawName.toLowerCase();
    const accounts = getAccountsMap();
    if (accounts[key]) {
        document.getElementById("loginStatus").textContent = t("auth_name_taken");
        return;
    }
    accounts[key] = { displayName: rawName, password: pass };
    saveAccountsMap(accounts);
    refreshAuthButtonsState();
    enterSession(rawName, false, false);
});

function verifyLoginCredentials() {
    const rawName = document.getElementById("authUsername").value.trim();
    const pass = document.getElementById("authPassword").value;
    const key = rawName.toLowerCase();
    const accounts = getAccountsMap();

    if (!rawName || !pass) {
        document.getElementById("loginStatus").textContent = t("auth_login_need_both");
        return null;
    }
    if (!accounts[key]) {
        document.getElementById("loginStatus").textContent = t("auth_not_found");
        return null;
    }
    if (accounts[key].password !== pass) {
        document.getElementById("loginStatus").textContent = t("auth_wrong_pass");
        return null;
    }
    return accounts[key].displayName;
}

document.getElementById("loginLoadBtn").addEventListener("click", () => {
    const validName = verifyLoginCredentials();
    if (!validName) return;
    enterSession(validName, false, true);
});

function returnToLoginScreen() {
    numAutoCashOut();
    saveGameProgress();
    isLoggedIn = false;
    isGuestMode = false;
    currentUser = "";
    playingTimeSec = 0;
    resetCheats();
    badges = createDefaultBadges();
    renderBadgesUI();
    renderPlayTimeUI();

    ["settingsModal", "patchModal", "adminModal", "chessModal", "optiChessModal", "debtModal", "darkWebModal", "familyModal", "charDetailModal", "petShopModal", "badgeDetailModal"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove("active");
    });

    document.getElementById("hudUser").textContent = "-";
    document.getElementById("guestWarnPill").classList.add("hidden");
    document.getElementById("authUsername").value = "";
    document.getElementById("authPassword").value = "";
    document.getElementById("loginStatus").textContent = "";
    document.getElementById("guestModeTopBtn").classList.remove("hidden");
    document.getElementById("loginOverlay").classList.add("active");
    refreshAuthButtonsState();
    refreshAudioMood();
}

document.getElementById("logoutBtn").addEventListener("click", returnToLoginScreen);

// === DATABASE SAVE & LOAD PER AKUN ===
function saveGameProgress() {
    if (!currentUser || !isLoggedIn || isGuestMode) return;
    const payload = {
        balance,
        playingTimeSec,
        dateISO: currentDate.toISOString(),
        familyHouseAssets,
        familyMembers,
        catalogStocks: familyCatalog.map(c => ({ id: c.id, stock: c.stock })),
        petStocks: petSuppliesCatalog.map(p => ({ id: p.id, stock: p.stock })),
        goodEndingTriggered,
        badEndingTriggered
    };
    try {
        localStorage.setItem(DB_PREFIX + currentUser.toLowerCase(), JSON.stringify(payload));
    } catch (_) {}
}

function loadGameProgress(username) {
    try {
        const raw = localStorage.getItem(DB_PREFIX + username.toLowerCase());
        if (!raw) return false;
        const data = JSON.parse(raw);
        balance = typeof data.balance === "number" ? data.balance : 50;
        playingTimeSec = typeof data.playingTimeSec === "number" ? data.playingTimeSec : 0;
        currentDate = data.dateISO ? new Date(data.dateISO) : new Date(2026, 0, 1);
        familyHouseAssets = Array.isArray(data.familyHouseAssets) ? data.familyHouseAssets : ["🏠 Rumah Utama"];
        familyMembers = Array.isArray(data.familyMembers) ? data.familyMembers : createInitialFamily();
        // Save lama: nama bawaan masih memakai peran ("Mama Sari") -> jadi nama saja
        const OLD_DEFAULT_NAMES = { "Mama Sari": "Sari", "Kakak Clara": "Clara", "Kakak Rafa": "Rafa", "Adik Bima": "Bima" };
        familyMembers.forEach(m => { if (m && OLD_DEFAULT_NAMES[m.name]) m.name = OLD_DEFAULT_NAMES[m.name]; });
        ensureBirthdays(familyMembers);
        goodEndingTriggered = !!data.goodEndingTriggered;
        badEndingTriggered = !!data.badEndingTriggered;

        if (Array.isArray(data.catalogStocks)) {
            data.catalogStocks.forEach(s => {
                const item = familyCatalog.find(c => c.id === s.id);
                if (item) item.stock = s.stock;
            });
        }
        if (Array.isArray(data.petStocks)) {
            data.petStocks.forEach(s => {
                const item = petSuppliesCatalog.find(c => c.id === s.id);
                if (item) item.stock = s.stock;
            });
        }
        familyMembers.forEach(m => {
            if (m.illness && !m.deceased) {
                m.sickStartedAt = Date.now();
                m.sickElapsedPausedMs = 0;
            }
        });
        nextIllnessAt = Date.now() + randomIllnessGap();
        nextStockResetAt = Date.now() + STOCK_REFRESH_MS;
        return true;
    } catch (_) {
        return false;
    }
}

window.addEventListener("beforeunload", () => {
    saveGameProgress();
});

function resetGameForPlayAgain() {
    clearTimeout(debtScheduleTimer);
    debtScheduleTimer = null;
    debtRemainingMs = null;
    debtLastTickAt = null;

    balance = cheatUnlimitedMoney ? 999999999 : (cheatUnlimitedDebt ? -999999999 : 50);
    preUnlimitedBalance = (cheatUnlimitedMoney || cheatUnlimitedDebt) ? 50 : null;
    currentDate = new Date(2026, 0, 1);
    familyHouseAssets = ["🏠 Rumah Utama"];
    familyMembers = createInitialFamily();
    familyCatalog = createInitialFamilyCatalog();
    petSuppliesCatalog = createInitialPetSupplies();

    playerHp = 100;
    goodEndingTriggered = false;
    badEndingTriggered = false;
    nextIllnessAt = Date.now() + randomIllnessGap();
    nextStockResetAt = Date.now() + STOCK_REFRESH_MS;

    saveGameProgress();
    globalDateEl.textContent = formatDateID(currentDate);
    updateBalanceUI();
    updateSirenState();
    updateEndRunButton();
}

// === TANGGAL BERJALAN (LEBIH LAMBAT), UMUR ANAK (=18 LANGSUNG KELUAR) & UMUR HEWAN ===
function formatDateID(d) {
    const monthsId = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const list = isEn() ? monthsEn : monthsId;
    return `${String(d.getDate()).padStart(2, "0")} ${list[d.getMonth()]} ${d.getFullYear()}`;
}

function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

// Berapa kali tanggal ulang tahun (bulan, tanggal) terlewati dalam rentang (prev, next]
function birthdaysPassed(prev, next, month, day) {
    let count = 0;
    for (let y = prev.getFullYear(); y <= next.getFullYear(); y++) {
        const d = (month === 1 && day === 29 && !isLeapYear(y)) ? 28 : day;
        const bd = new Date(y, month, d, 0, 0, 0);
        if (bd > prev && bd <= next) count++;
    }
    return count;
}

function formatBirthday(m) {
    if (typeof m.birthMonth !== "number") return "";
    const monthsId = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${m.birthDay} ${(isEn() ? monthsEn : monthsId)[m.birthMonth]}`;
}

// Umur bertambah 1 tahun TEPAT di hari ulang tahun masing-masing
function ageUpMember(m) {
    if (!m || m.deceased) return;
    if (m.isChild && !m.movedOut) {
        m.age += 1;
        const baseRole = m.role.split(" (")[0];
        m.role = `${baseRole} (${m.age} Thn)`;
        if (m.roleEn) {
            const baseEn = m.roleEn.split(" (")[0];
            m.roleEn = `${baseEn} (${m.age} yo)`;
        }
        showToast(`🎂 ${isEn() ? "Happy Birthday" : "Selamat Ulang Tahun"}, ${m.name}!`,
            isEn() ? `${m.name} is now ${m.age} years old.` : `${m.name} kini berumur ${m.age} tahun.`);
        if (m.age >= 18) {
            triggerChildGraduationScene(m);
        }
    }
    if (m.isPet) {
        m.age = (m.age || 1) + 1;
        showToast(`🎂 ${isEn() ? "Happy Birthday" : "Selamat Ulang Tahun"}, ${m.name}!`,
            isEn() ? `${m.name} is now ${m.age} years old.` : `${m.name} kini berumur ${m.age} tahun.`);
        const limitAge = m.deathAge || m.maxAge || 12;
        if (m.age >= limitAge && !cheatImmortalFamily) {
            killMemberWithReason(m, isEn()
                ? `Passed away due to old age (${m.age} yrs).`
                : `Meninggal karena usia tua (${m.age} tahun).`);
        }
    }
}

// Kalender maju 1 hari tiap 300 ms (± 1,5x lebih cepat dari sebelumnya),
// sehingga umur bertambah TEPAT di tanggal ulang tahun, bukan beberapa hari sesudahnya.
let calendarTickCount = 0;
setInterval(() => {
    if (!isLoggedIn || isGamePaused()) return;
    const prevDate = new Date(currentDate.getTime());
    currentDate.setDate(currentDate.getDate() + 1);
    globalDateEl.textContent = formatDateID(currentDate);

    familyMembers.slice().forEach(m => {
        if (!m || m.deceased || !(m.isChild || m.isPet)) return;
        if (typeof m.birthMonth !== "number") ensureBirthdays([m]);
        const n = birthdaysPassed(prevDate, currentDate, m.birthMonth, m.birthDay);
        for (let k = 0; k < n; k++) ageUpMember(m);
    });
    calendarTickCount++;
    if (calendarTickCount % 15 === 0) saveGameProgress();
}, 300);

// === RESET STOK SETIAP 5 MENIT + COUNTDOWN TOKO + PLAYING TIME ===
setInterval(() => {
    const now = Date.now();
    const realDeltaSec = Math.floor((now - lastRealSecondAt) / 1000);
    if (realDeltaSec >= 1) {
        lastRealSecondAt += realDeltaSec * 1000;
        if (isLoggedIn) {
            playingTimeSec += realDeltaSec;
            renderPlayTimeUI();
        }
    }

    if (!isLoggedIn) return;
    if (isGamePaused()) {
        nextStockResetAt += 1000;
        refreshShopResetCountdowns();
        return;
    }
    if (now >= nextStockResetAt) {
        resetAllShopStocks();
        nextStockResetAt = now + STOCK_REFRESH_MS;
    }
    refreshShopResetCountdowns();
}, 1000);

// === FLUKTUASI HARGA ===
setInterval(() => {
    if (!isLoggedIn || isGamePaused()) return;
    familyCatalog.forEach(item => {
        const delta = (Math.random() * 0.24) - 0.12;
        item.price = Math.max(5, Math.round(item.basePrice * (1 + delta)));
    });
    if (selectedCharId) renderGiftCatalog();
}, 9000);

// === JADWAL DEBT COLLECTOR (40 DETIK - 1 MENIT 40 DETIK) ===
function syncDebtCollectorSchedule() {
    if (cheatNoDebt || (balance >= 0 && !cheatUnlimitedDebt) || !isLoggedIn) {
        clearTimeout(debtScheduleTimer);
        debtScheduleTimer = null;
        debtRemainingMs = null;
        debtLastTickAt = null;
        return;
    }

    if (isGamePaused()) {
        if (debtScheduleTimer) {
            clearTimeout(debtScheduleTimer);
            debtScheduleTimer = null;
        }
        if (debtRemainingMs !== null && debtLastTickAt !== null) {
            debtRemainingMs = Math.max(1000, debtRemainingMs - (Date.now() - debtLastTickAt));
            debtLastTickAt = Date.now();
        }
        return;
    }

    if (debtRemainingMs === null) {
        debtRemainingMs = Math.floor(Math.random() * (DEBT_MAX_INTERVAL_MS - DEBT_MIN_INTERVAL_MS + 1)) + DEBT_MIN_INTERVAL_MS;
    }
    debtLastTickAt = Date.now();

    if (!debtScheduleTimer && !document.getElementById("debtModal").classList.contains("active")) {
        debtScheduleTimer = setTimeout(() => {
            debtScheduleTimer = null;
            debtRemainingMs = null;
            debtLastTickAt = null;
            if (isLoggedIn && !cheatNoDebt && (balance < 0 || cheatUnlimitedDebt) && !isPlaying && !isGamePaused()) {
                openDebtCollectorBossfight();
            } else {
                syncDebtCollectorSchedule();
            }
        }, debtRemainingMs);
    }
}

function formatMoney(n) {
    const abs = Math.abs(Math.round(n)).toLocaleString("en-US");
    return (n < 0 ? "-$" : "$") + abs;
}

function balanceLabel() {
    if (cheatUnlimitedMoney) return "$∞";
    if (cheatUnlimitedDebt) return "-$∞";
    return formatMoney(balance);
}

function updateBalanceUI() {
    if (cheatUnlimitedMoney) balance = 999999999;
    if (cheatUnlimitedDebt) balance = -999999999;
    globalBalanceEl.textContent = balanceLabel();
    globalBalanceEl.style.color = (balance < 0 || cheatUnlimitedDebt) ? "#ff5252" : "#00e676";

    if (!cheatUnlimitedMoney && balance >= 5000) {
        unlockBadge("millionaire");
    }

    const balLabel = balanceLabel();
    const modalBal = document.getElementById("modalBalanceDisplay");
    if (modalBal) modalBal.textContent = balLabel;
    const petBal = document.getElementById("petBalanceDisplay");
    if (petBal) petBal.textContent = balLabel;
    const animalBal = document.getElementById("animalShopBalanceDisplay");
    if (animalBal) animalBal.textContent = balLabel;

    const canAccessDarkWeb = cheatTorBrowser || (!cheatUnlimitedMoney && (balance <= DARKWEB_DEBT_THRESHOLD || cheatUnlimitedDebt));
    document.getElementById("toggleDarkWebBtn").classList.toggle("hidden", !canAccessDarkWeb);

    syncDebtCollectorSchedule();
    updateGambleButton();
    if (selectedCharId) renderGiftCatalog();
    saveGameProgress();
}
window.updateBalanceUI = updateBalanceUI;

// === BOSSFIGHT DEBT COLLECTOR ===
const debtMutations = [
    { minDebt: 35000, id: "titan", name: "Titan Utang Mutan", nameEn: "Mutated Debt Titan", mutation: "Mutasi: 🔥 Bakar + 🧪 Racun", mutationEn: "Mutation: 🔥 Burn + 🧪 Poison", avatar: "🦍", hp: 250, scale: 1.38, atk: 24, effect: "burn_poison", hint: "Kekuatan: Bakar & Racun", hintEn: "Power: Burn & Poison" },
    { minDebt: 15000, id: "fire", name: "Algojo Api Mutan", nameEn: "Flame Enforcer", mutation: "Mutasi: 🔥 Pembakar", mutationEn: "Mutation: 🔥 Scorcher", avatar: "👹", hp: 190, scale: 1.26, atk: 19, effect: "burn", hint: "Kekuatan: Membakar", hintEn: "Power: Burn" },
    { minDebt: 5000, id: "poison", name: "Penagih Beracun", nameEn: "Toxic Collector", mutation: "Mutasi: 🧪 Racun Korosif", mutationEn: "Mutation: 🧪 Venom", avatar: "🧟‍♂️", hp: 150, scale: 1.18, atk: 15, effect: "poison", hint: "Kekuatan: Meracuni", hintEn: "Power: Poison" },
    { minDebt: 1000, id: "knife", name: "Preman Bersenjata Pisau", nameEn: "Knife Thug", mutation: "Mutasi: 🗡️ Pisau Tajam", mutationEn: "Mutation: 🗡️ Sharp Blade", avatar: "🧔🏼‍♂️", hp: 120, scale: 1.1, atk: 16, effect: "knife", hint: "Kekuatan: Pisau Kritis", hintEn: "Power: Critical Blade" },
    { minDebt: 0, id: "normal", name: "Penagih Hutang", nameEn: "Debt Collector", mutation: "Mutasi: 👊 Pukulan Keras", mutationEn: "Mutation: 👊 Heavy Punch", avatar: "🧑🏽", hp: 95, scale: 1.0, atk: 11, effect: "normal", hint: "Kekuatan: Pukulan Biasa", hintEn: "Power: Heavy Strike" }
];

function getDebtCollectorByMinus(absMinus) {
    return debtMutations.find(m => absMinus >= m.minDebt) || debtMutations[debtMutations.length - 1];
}

function stopDebtTimers() {
    clearInterval(debtAttackTimer);
    clearInterval(debtStatusTimer);
    debtAttackTimer = null;
    debtStatusTimer = null;
}

function openDebtCollectorBossfight() {
    if (cheatNoDebt) return;
    const absMinus = cheatUnlimitedDebt ? 999999 : Math.abs(balance);
    activeDebtEnemy = getDebtCollectorByMinus(absMinus);

    debtMaxHp = activeDebtEnemy.hp;
    debtHp = activeDebtEnemy.hp;
    playerMaxHp = 100;
    playerHp = 100;
    playerBurnTicks = 0;
    playerPoisonTicks = 0;

    const enemySprite = document.getElementById("debtMonsterAvatar");
    enemySprite.textContent = activeDebtEnemy.avatar;
    enemySprite.style.transform = `scale(${activeDebtEnemy.scale})`;

    const enemyName = isEn() ? activeDebtEnemy.nameEn : activeDebtEnemy.name;
    document.getElementById("debtTitle").textContent = `🥊 ${enemyName}`;
    document.getElementById("debtMutationTag").textContent = isEn() ? activeDebtEnemy.mutationEn : activeDebtEnemy.mutation;
    document.getElementById("enemyPowerHint").textContent = isEn() ? activeDebtEnemy.hintEn : activeDebtEnemy.hint;
    document.getElementById("debtMinusLabel").textContent = cheatUnlimitedDebt ? "-$∞" : `-$${absMinus.toLocaleString("en-US")}`;
    document.getElementById("debtStatusMsg").textContent = t("debt_start");
    updateBossfightBars();

    stopDebtTimers();

    debtStatusTimer = setInterval(() => {
        if (debtHp <= 0 || playerHp <= 0 || !document.getElementById("debtModal").classList.contains("active")) {
            stopDebtTimers();
            return;
        }
        let dotDmg = 0;
        if (playerBurnTicks > 0) { dotDmg += 5; playerBurnTicks--; }
        if (playerPoisonTicks > 0) { dotDmg += 4; playerPoisonTicks--; }
        if (dotDmg > 0) {
            playerHp = Math.max(0, playerHp - dotDmg);
            updateBossfightBars();
            if (playerHp <= 0) handlePlayerDefeatedByDebt();
        }
    }, 1200);

    debtAttackTimer = setInterval(() => {
        if (debtHp <= 0 || playerHp <= 0 || !document.getElementById("debtModal").classList.contains("active")) {
            stopDebtTimers();
            return;
        }
        GameAudio.punch();
        let dmg = activeDebtEnemy.atk;
        if (activeDebtEnemy.effect === "knife" && Math.random() < 0.45) dmg += 8;
        if (activeDebtEnemy.effect === "burn" || activeDebtEnemy.effect === "burn_poison") playerBurnTicks = 3;
        if (activeDebtEnemy.effect === "poison" || activeDebtEnemy.effect === "burn_poison") playerPoisonTicks = 3;

        playerHp = Math.max(0, playerHp - dmg);
        const dadSp = document.getElementById("playerFighterSprite");
        dadSp.classList.remove("hit-shake");
        void dadSp.offsetWidth;
        dadSp.classList.add("hit-shake");

        const eName = isEn() ? activeDebtEnemy.nameEn : activeDebtEnemy.name;
        document.getElementById("debtStatusMsg").textContent = t("debt_attacked", { name: eName, dmg });
        updateBossfightBars();

        if (playerHp <= 0) handlePlayerDefeatedByDebt();
    }, 2400);

    document.getElementById("debtModal").classList.add("active");
    syncDebtCollectorSchedule();
    refreshAudioMood();
}

function handlePlayerDefeatedByDebt() {
    stopDebtTimers();
    document.getElementById("debtModal").classList.remove("active");
    syncDebtCollectorSchedule();
    refreshAudioMood();
    triggerDrowningInDebtEnding(false);
}

function updateBossfightBars() {
    document.getElementById("playerHpBar").style.width = `${Math.max(0, (playerHp / playerMaxHp) * 100)}%`;
    document.getElementById("playerHpText").textContent = `${t("debt_hp_dad")}: ${playerHp}/${playerMaxHp}`;
    document.getElementById("debtHpBar").style.width = `${Math.max(0, (debtHp / debtMaxHp) * 100)}%`;
    document.getElementById("debtHpText").textContent = `${t("debt_hp_enemy")}: ${debtHp}/${debtMaxHp}`;

    const statuses = [];
    if (playerBurnTicks > 0) statuses.push(t("debt_burn"));
    if (playerPoisonTicks > 0) statuses.push(t("debt_poison"));
    document.getElementById("playerStatusDots").textContent = statuses.join(" • ");
}

function handleDebtVictory() {
    stopDebtTimers();
    unlockBadge("debt_fighter");
    if (activeDebtEnemy && activeDebtEnemy.id === "titan") {
        unlockBadge("titan_slayer");
    }
    document.getElementById("debtModal").classList.remove("active");
    refreshAudioMood();
    syncDebtCollectorSchedule();
}

document.getElementById("debtPunchBtn").addEventListener("click", () => {
    if (debtHp <= 0 || playerHp <= 0) return;
    GameAudio.punch();
    debtHp = Math.max(0, debtHp - 34);

    const enemySp = document.getElementById("debtMonsterAvatar");
    enemySp.classList.remove("hit-shake");
    void enemySp.offsetWidth;
    enemySp.classList.add("hit-shake");

    updateBossfightBars();
    if (debtHp <= 0) handleDebtVictory();
});

document.getElementById("debtGuardBtn").addEventListener("click", () => {
    if (debtHp <= 0 || playerHp <= 0) return;
    playerHp = Math.min(playerMaxHp, playerHp + 16);
    playerBurnTicks = Math.max(0, playerBurnTicks - 1);
    playerPoisonTicks = Math.max(0, playerPoisonTicks - 1);
    debtHp = Math.max(0, debtHp - 10);
    updateBossfightBars();

    if (debtHp <= 0) handleDebtVictory();
    else document.getElementById("debtStatusMsg").textContent = t("debt_guarded");
});

function notifyMemberSick(member) {
    if (!member || !member.illness) return;
    const illName = (isEn() && member.illness.nameEn) ? member.illness.nameEn : member.illness.name;
    showToast(t("family_sick_toast"), t("family_sick_msg", {
        name: member.name,
        illness: illName,
        med: member.illness.medName
    }));
}

function notifyMemberDead(member) {
    if (!member) return;
    showToast(t("family_dead_toast"), t("family_dead_msg", { name: member.name }));
}

// === PENYAKIT (TIAP 40 DETIK - 1 MENIT 40 DETIK, BISA 1 ATAU LEBIH TERMASUK HEWAN) ===
function assignRandomIllness(member) {
    if (cheatImmortalFamily) return;
    if (member.deceased || member.movedOut || member.illness) return;
    const activeSickCount = familyMembers.filter(m => !m.deceased && !m.movedOut && m.illness).length;
    if (activeSickCount >= MAX_CONCURRENT_SICK) return;

    member.illness = member.isPet
        ? animalIllnesses[Math.floor(Math.random() * animalIllnesses.length)]
        : illnesses[Math.floor(Math.random() * illnesses.length)];
    member.sickStartedAt = Date.now();
    member.sickElapsedPausedMs = 0;
    notifyMemberSick(member);
}

function getEffectiveSickElapsedMs(member, now) {
    if (!member.sickStartedAt) return 0;
    return Math.max(0, (now - member.sickStartedAt) - (member.sickElapsedPausedMs || 0));
}

function killMemberWithReason(member, reasonText) {
    if (cheatImmortalFamily) return;
    if (member.deceased) return;
    member.deceased = true;
    member.health = 0;
    member.illness = null;
    member.sickStartedAt = null;
    member.sickElapsedPausedMs = 0;
    member.depressed = false;
    member.deathReason = reasonText;
    member.lastReaction = reasonText;

    notifyMemberDead(member);
    updateEndRunButton();
    checkAllDeceasedBadEnding();
}

function inflictDisabilityOrDeath(member) {
    if (cheatImmortalFamily) {
        member.health = 100;
        return;
    }
    if (member.deceased) return;
    if (member.isPet) {
        killMemberWithReason(member, isEn() ? "Passed away due to failing health." : "Meninggal karena kesehatan menurun drastis.");
        return;
    }
    const avail = member.bodyParts.filter(p => !member.disabilities.some(d => d.part === p));
    if (avail.length > 0 && Math.random() < 0.65) {
        const part = avail[Math.floor(Math.random() * avail.length)];
        member.disabilities.push({ part, label: `Cacat ${part}` });
        member.health = 35;
        member.illness = null;
        member.sickStartedAt = null;
        member.sickElapsedPausedMs = 0;
        member.lastReaction = isEn() ? `Suffered an injury on ${part}.` : `Mengalami cacat pada ${part}.`;
    } else {
        killMemberWithReason(member, isEn() ? "Passed away due to complete physical collapse." : "Meninggal karena kondisi tubuh melemah total.");
    }
}

function updateEndRunButton() {
    const humans = familyMembers.filter(m => !m.isPet && !m.movedOut);
    const deadHumans = humans.filter(m => m.deceased);
    const aliveHumans = humans.filter(m => !m.deceased);
    const showEndRun = deadHumans.length >= 1 && aliveHumans.length >= 1;
    document.getElementById("endRunBtn").classList.toggle("hidden", !showEndRun);
}

document.getElementById("endRunBtn").addEventListener("click", () => {
    const deadHumans = familyMembers.filter(m => !m.isPet && m.deceased);
    if (deadHumans.length === 0) return;

    const namesList = deadHumans.map(d => d.name).join(", ");
    playAnimatedEnding({
        theme: "funeral",
        graveCount: deadHumans.length,
        badge: isEn() ? "END RUN • FAMILY FUNERAL" : "END RUN • PEMAKAMAN KELUARGA",
        title: isEn() ? "Remembering Those Lost" : "Mengenang yang Telah Tiada",
        durationSec: 20,
        mood: "funeral",
        isEnding: true,
        isPreview: false,
        setupFn: ({ caption }) => {
            caption.textContent = isEn()
                ? `Through heavy rain, Dad walks toward the graves of ${namesList}...`
                : `Di bawah guyuran hujan, Ayah berjalan menuju makam ${namesList}...`;
        },
        tickFn: (sec, { caption }) => {
            if (sec === 10) {
                caption.textContent = isEn()
                    ? `[Father POV] Kneeling before the rain-soaked gravestones, Dad lays flowers for ${namesList}.`
                    : `[POV Ayah] Berlutut di depan batu nisan, Ayah meletakkan bunga untuk ${namesList}.`;
            }
        }
    });
});

function checkAllDeceasedBadEnding() {
    if (badEndingTriggered || cheatImmortalFamily) return;
    const humans = familyMembers.filter(m => !m.isPet && !m.movedOut);
    if (humans.length > 0 && humans.every(m => m.deceased)) {
        triggerAllDeceasedBadEnding(false);
    }
}

function updateSirenState() {
    const anyDepressed = !cheatImmortalFamily && familyMembers.some(m => !m.deceased && !m.movedOut && !m.isPet && m.depressed);
    const sirenBar = document.getElementById("sirenBar");
    sirenBar.classList.toggle("hidden", !anyDepressed);
    document.body.classList.toggle("siren-active", anyDepressed);
}

function getEmotionState(member) {
    if (member.deceased) return { label: isEn() ? "🕊️ Deceased" : "🕊️ Wafat", color: "#90a4ae" };
    if (member.isPet) {
        if (member.illness) return { label: `🤒 ${member.illness.name}`, color: "#ff5252" };
        return member.fun >= 50 ? { label: isEn() ? "🐾 Playful" : "🐾 Ceria", color: "#69f0ae" } : { label: isEn() ? "🐾 Tired" : "🐾 Lesu", color: "#ffd740" };
    }
    if (member.graduated) return { label: `🎓 ${isEn() && member.profession ? member.profession.jobEn : member.profession.job}`, color: "#80cbc4" };
    if (member.depressed) return { label: isEn() ? "🖤 DEPRESSED" : "🖤 DEPRESI", color: "#ea80fc" };
    if (member.illness) return { label: `🤒 ${isEn() && member.illness.nameEn ? member.illness.nameEn : member.illness.name}`, color: "#ff5252" };
    if (member.love < 25 || member.fun < 10) return { label: isEn() ? "😡 Angry" : "😡 Marah", color: "#ff1744" };
    if (member.fun < 35) return { label: isEn() ? "😢 Sad" : "😢 Sedih", color: "#40c4ff" };
    if (member.fun < 55 || member.boredom > 70) return { label: isEn() ? "😒 Bored" : "😒 Bosan", color: "#ffd740" };
    return { label: isEn() ? "😊 Happy" : "😊 Bahagia", color: "#69f0ae" };
}

function updateFamilyAlertBadge() {
    const needsAlert = familyMembers.some(m =>
        !m.deceased && !m.movedOut && (m.illness || (!m.isPet && (m.depressed || m.fun < 35)))
    );
    document.getElementById("familyAlertBadge").classList.toggle("hidden", !needsAlert);
}

function refreshFamilyViews() {
    if (document.getElementById("familyModal").classList.contains("active")) renderFamilyGrid();
    if (selectedCharId) updateCharDetailView();
}

function refreshSickCountdowns(now = Date.now()) {
    document.querySelectorAll(".sick-countdown").forEach(el => {
        const m = familyMembers.find(x => x.id === el.dataset.id);
        if (!m || !m.illness || m.deceased) return;
        const left = Math.max(0, Math.ceil((SICK_DEADLINE_MS - getEffectiveSickElapsedMs(m, now)) / 1000));
        const txt = String(left);
        if (el.textContent !== txt) el.textContent = txt;
    });
}

// Tick 1 detik: kebutuhan keluarga + penyakit (BERHENTI TOTAL saat bossfight/catur/drama)
setInterval(() => {
    if (!isLoggedIn) return;
    if (isGamePaused()) {
        syncDebtCollectorSchedule();
        return;
    }

    const now = Date.now();
    statsTick++;
    const healthStep = statsTick % HEALTH_DECAY_EVERY_TICKS === 0 ? 1 : 0;
    const funStep = statsTick % FUN_DECAY_EVERY_TICKS === 0 ? 1 : 0;
    const boredomStep = statsTick % BOREDOM_RISE_EVERY_TICKS === 0 ? 1 : 0;

    if (cheatImmortalFamily) {
        familyMembers.forEach(m => {
            if (!m.deceased) {
                m.illness = null;
                m.sickStartedAt = null;
                m.sickElapsedPausedMs = 0;
                m.health = Math.max(m.health, 95);
            }
        });
        updateSirenState();
        updateFamilyAlertBadge();
        return;
    }

    familyMembers.forEach(m => {
        if (m.deceased || m.movedOut) return;

        if (m.isPet) {
            m.fun = Math.max(0, m.fun - funStep);
            m.health = Math.max(0, m.health - healthStep);
            if (m.health <= 0) inflictDisabilityOrDeath(m);
            return;
        }

        m.boredom = Math.min(100, m.boredom + boredomStep);
        m.fun = Math.max(-25, m.fun - funStep);
        m.health = Math.max(0, m.health - healthStep);
        if (m.fun < 25 && funStep > 0) m.love = Math.max(0, m.love - 1);

        if (m.health <= 0) inflictDisabilityOrDeath(m);

        if (!m.depressed && m.fun < 0 && m.boredom < 35 && Math.random() < 0.04) {
            m.depressed = true;
            m.depressionStep = 1;
            m.lastReaction = isEn() ? "Feeling overwhelmed..." : "Merasa tertekan...";
        }
    });

    if (now >= nextIllnessAt) {
        nextIllnessAt = now + randomIllnessGap();
        const currentSickCount = familyMembers.filter(m => !m.deceased && !m.movedOut && m.illness).length;
        if (currentSickCount < MAX_CONCURRENT_SICK && Math.random() < ILLNESS_CHANCE) {
            const healthyCandidates = familyMembers.filter(m => !m.deceased && !m.movedOut && !m.illness);
            if (healthyCandidates.length > 0) {
                const idx1 = Math.floor(Math.random() * healthyCandidates.length);
                assignRandomIllness(healthyCandidates[idx1]);
                // 30% peluang ada anggota lain (termasuk hewan) ikut sakit bersamaan
                if (healthyCandidates.length > 1 && Math.random() < 0.30) {
                    const remaining = healthyCandidates.filter((_, i) => i !== idx1);
                    assignRandomIllness(remaining[Math.floor(Math.random() * remaining.length)]);
                }
            }
        }
    }

    updateSirenState();
    updateFamilyAlertBadge();
    refreshFamilyViews();
    saveGameProgress();
}, 1000);

// Tick 250 ms: countdown penyakit (juga berhenti saat bossfight/catur/drama)
setInterval(() => {
    const now = Date.now();
    const dt = now - lastFastTickAt;
    lastFastTickAt = now;
    if (!isLoggedIn) return;

    if (isGamePaused()) {
        nextIllnessAt += dt;
        familyMembers.forEach(m => {
            if (!m.deceased && m.illness) m.sickElapsedPausedMs = (m.sickElapsedPausedMs || 0) + dt;
        });
        return;
    }
    if (cheatImmortalFamily) return;

    let someoneDied = false;
    familyMembers.forEach(m => {
        if (m.deceased || m.movedOut || !m.illness) return;
        if (getEffectiveSickElapsedMs(m, now) >= SICK_DEADLINE_MS) {
            killMemberWithReason(m, isEn()
                ? `Passed away because ${m.illness.nameEn || m.illness.name} went untreated for over 90 seconds.`
                : `Meninggal karena ${m.illness.name} tidak ditangani lebih dari 1 menit 30 detik.`);
            someoneDied = true;
        }
    });

    refreshSickCountdowns(now);
    if (someoneDied) {
        updateSirenState();
        updateFamilyAlertBadge();
        refreshFamilyViews();
    }
}, 250);

// === PANGGUNG ANIMASI SINEMATIK + TOMBOL SKIP ===
let dramaInterval = null;

function playAnimatedEnding({ theme, graveCount, kidsCount, mamaAlive, badge, title, durationSec, mood, isEnding, isPreview, ratingHtml, setupFn, tickFn, onFinish, continueAfter }) {
    // Admin: tanpa adegan. Adegan biasa dilewati total; ending tetap muncul
    // (judul + pilihan) tapi tanpa animasi. Preview dari Admin Panel tetap normal.
    const skipAnimation = cheatNoScenes && !isPreview;
    if (skipAnimation && !isEnding) {
        if (onFinish) onFinish();
        return;
    }
    isDramaPlaying = true;
    syncDebtCollectorSchedule();

    const modal = document.getElementById("dramaModal");
    const closeBtn = document.getElementById("closeDramaBtn");
    const skipBtn = document.getElementById("skipDramaBtn");
    const endingGroup = document.getElementById("endingChoiceGroup");
    const closePreviewBtn = document.getElementById("closePreviewBtn");
    const ratingBox = document.getElementById("ratingResultBox");
    const bar = document.getElementById("dramaProgressBar");
    const timerText = document.getElementById("dramaTimerText");
    const caption = document.getElementById("dramaCaption");

    document.getElementById("dramaStageBadge").textContent = badge;
    document.getElementById("dramaTitle").textContent = title;
    closeBtn.classList.add("hidden");
    endingGroup.classList.add("hidden");
    if (closePreviewBtn) closePreviewBtn.classList.toggle("hidden", !isPreview);
    skipBtn.classList.remove("hidden");
    bar.style.width = "0%";
    timerText.textContent = `0s / ${durationSec}s`;

    if (ratingHtml) {
        ratingBox.innerHTML = ratingHtml;
        ratingBox.classList.remove("hidden");
    } else {
        ratingBox.classList.add("hidden");
    }

    let elapsed = 0;
    if (setupFn) setupFn({ caption });
    modal.classList.add("active");

    const stageEl = document.getElementById("dramaStage");
    if (stageEl) stageEl.classList.toggle("hidden", skipAnimation);
    if (window.CinematicScenes && !skipAnimation) {
        window.CinematicScenes.start({
            theme: theme || "graduation",
            graveCount: graveCount || 1,
            kidsCount: kidsCount || 3,
            mamaAlive: mamaAlive !== false,
            durationSec,
            getElapsed: () => elapsed
        });
    }

    if (mood) {
        if (GameAudio.setEndingSceneLength) GameAudio.setEndingSceneLength(mood, durationSec);
        GameAudio.startMoodMusic(mood);
    }

    const finishPlayback = () => {
        clearInterval(dramaInterval);
        skipBtn.classList.add("hidden");
        if (isEnding) {
            endingGroup.classList.remove("hidden");
            // Admin: boleh lanjut main setelah seluruh keluarga meninggal
            if (continueAfter) closeBtn.classList.remove("hidden");
        } else {
            closeBtn.classList.remove("hidden");
        }
    };

    clearInterval(dramaInterval);
    if (skipAnimation) {
        elapsed = durationSec;
        bar.style.width = "100%";
        timerText.textContent = `${durationSec}s / ${durationSec}s`;
        if (tickFn) tickFn(durationSec, { caption });
        finishPlayback();
    } else {
        dramaInterval = setInterval(() => {
            elapsed += 1;
            const pct = Math.min(100, Math.round((elapsed / durationSec) * 100));
            bar.style.width = `${pct}%`;
            timerText.textContent = `${elapsed}s / ${durationSec}s`;

            if (tickFn) tickFn(elapsed, { caption });

            if (elapsed >= durationSec) {
                finishPlayback();
            }
        }, 1000);
    }

    skipBtn.onclick = () => {
        clearInterval(dramaInterval);
        if (isEnding) {
            elapsed = durationSec;
            bar.style.width = "100%";
            timerText.textContent = `${durationSec}s / ${durationSec}s`;
            if (tickFn) tickFn(durationSec, { caption });
            finishPlayback();
        } else {
            modal.classList.remove("active");
            if (window.CinematicScenes) window.CinematicScenes.stop();
            isDramaPlaying = false;
            syncDebtCollectorSchedule();
            refreshAudioMood();
            if (onFinish) onFinish();
        }
    };

    closeBtn.onclick = () => {
        modal.classList.remove("active");
        if (window.CinematicScenes) window.CinematicScenes.stop();
        isDramaPlaying = false;
        syncDebtCollectorSchedule();
        refreshAudioMood();
        if (onFinish) onFinish();
    };

    if (closePreviewBtn) {
        closePreviewBtn.onclick = () => {
            clearInterval(dramaInterval);
            modal.classList.remove("active");
            if (window.CinematicScenes) window.CinematicScenes.stop();
            isDramaPlaying = false;
            syncDebtCollectorSchedule();
            refreshAudioMood();
        };
    }
}

document.getElementById("playAgainBtn").addEventListener("click", () => {
    clearInterval(dramaInterval);
    if (window.CinematicScenes) window.CinematicScenes.stop();
    document.getElementById("dramaModal").classList.remove("active");
    isDramaPlaying = false;
    resetGameForPlayAgain();
    refreshAudioMood();
});

document.getElementById("theEndBtn").addEventListener("click", () => {
    clearInterval(dramaInterval);
    if (window.CinematicScenes) window.CinematicScenes.stop();
    document.getElementById("dramaModal").classList.remove("active");
    isDramaPlaying = false;
    returnToLoginScreen();
});

function triggerChildGraduationScene(child) {
    const prof = professions[Math.floor(Math.random() * professions.length)];
    child.graduated = true;
    child.movedOut = true;
    child.profession = prof;
    child.avatar = prof.outfit;
    child.illness = null;
    child.sickStartedAt = null;
    child.sickElapsedPausedMs = 0;
    child.depressed = false;
    child.lastReaction = isEn()
        ? `Goodbye Dad, I'm starting work as a ${prof.jobEn}.`
        : `Pamit Ayah, aku bekerja sebagai ${prof.job}.`;

    if (selectedCharId === child.id) {
        document.getElementById("charDetailModal").classList.remove("active");
        selectedCharId = null;
    }
    updateSirenState();
    updateFamilyAlertBadge();
    renderFamilyGrid();
    saveGameProgress();
    unlockBadge("grad_18");

    const jobTitle = isEn() ? prof.jobEn : prof.job;
    const jobPlace = isEn() ? prof.placeEn : prof.place;

    playAnimatedEnding({
        theme: "graduation",
        badge: isEn() ? "AGE 18 • FAREWELL" : "USIA 18 • BERPAMITAN",
        title: isEn() ? `${child.name} Graduates (${jobTitle})` : `${child.name} Lulus & Bekerja (${jobTitle})`,
        durationSec: 20,
        mood: "graduation",
        isEnding: false,
        isPreview: false,
        setupFn: ({ caption }) => {
            caption.textContent = isEn()
                ? `${child.name} stands ready in their new ${jobTitle} uniform.`
                : `${child.name} berdiri tegak mengenakan seragam ${jobTitle}.`;
        },
        tickFn: (sec, { caption }) => {
            if (sec === 5) {
                caption.textContent = isEn()
                    ? `"Dad, I got accepted as a ${jobTitle} at the ${jobPlace}."`
                    : `"Ayah, aku diterima sebagai ${jobTitle} di ${jobPlace}."`;
            } else if (sec === 11) {
                caption.textContent = isEn()
                    ? `${child.name} embraces Dad warmly before moving out.`
                    : `${child.name} memeluk Ayah hangat sebelum pindah rumah.`;
            } else if (sec === 16) {
                caption.textContent = isEn()
                    ? `${child.name} steps into the golden sunlight toward a new life.`
                    : `${child.name} melangkah keluar pintu menuju masa depan barunya.`;
            }
        },
        onFinish: () => {
            checkGoodEndingAllGraduated();
        }
    });
}

function calculateGoodEndingRating() {
    const humans = familyMembers.filter(m => !m.isPet);
    const alive = humans.filter(m => !m.deceased);
    const deadCount = humans.length - alive.length;
    const totalDisabilities = humans.reduce((acc, m) => acc + (m.disabilities ? m.disabilities.length : 0), 0);

    const avgFun = alive.length ? alive.reduce((s, m) => s + Math.max(0, m.fun), 0) / alive.length : 0;
    const avgLove = alive.length ? alive.reduce((s, m) => s + m.love, 0) / alive.length : 0;

    let score = Math.round((avgFun * 0.45) + (avgLove * 0.55));
    score -= deadCount * 20;
    score -= totalDisabilities * 12;
    score = Math.max(0, Math.min(100, score));

    let grade = "C";
    if (score >= 88) grade = "S";
    else if (score >= 74) grade = "A";
    else if (score >= 55) grade = "B";

    return isEn()
        ? `<strong>🏆 Fatherhood Rating: Grade ${grade} (${score}/100 Pts)</strong><br><small>Happy: ${Math.round(avgFun)}% • Love: ${Math.round(avgLove)}% • Injury Penalty (-${totalDisabilities * 12} pts)</small>`
        : `<strong>🏆 Rating Perjalanan Ayah: Grade ${grade} (${score}/100 Poin)</strong><br><small>Senang: ${Math.round(avgFun)}% • Sayang: ${Math.round(avgLove)}% • Penalti Cacat (-${totalDisabilities * 12} poin, ${totalDisabilities} cacat)</small>`;
}

function checkGoodEndingAllGraduated() {
    if (goodEndingTriggered) return;
    const children = familyMembers.filter(m => m.isChild);
    const aliveChildren = children.filter(c => !c.deceased);
    if (aliveChildren.length > 0 && aliveChildren.every(c => c.graduated)) {
        triggerGoodEndingScene(false);
    }
}

// === UI KELUARGA ===
const familyModal = document.getElementById("familyModal");
document.getElementById("toggleFamilyBtn").addEventListener("click", () => {
    renderFamilyGrid();
    familyModal.classList.add("active");
});

document.getElementById("closeFamilyModalBtn").addEventListener("click", () => {
    familyModal.classList.remove("active");
});

document.getElementById("toggleFamilyAssetsBtn").addEventListener("click", () => {
    const panel = document.getElementById("familyAssetsPanel");
    panel.classList.toggle("hidden");
    if (!panel.classList.contains("hidden")) renderFamilyAssetsSummary();
});

function renderFamilyAssetsSummary() {
    const container = document.getElementById("familyAssetsContent");
    const houseHtml = `
        <div class="asset-owner-card">
            <h4>${isEn() ? "🏠 Properties" : "🏠 Properti"}</h4>
            <ul>${familyHouseAssets.map(h => `<li>• ${h}</li>`).join("") || `<li>• ${isEn() ? "Pawned" : "Tergadai"}</li>`}</ul>
        </div>
    `;
    const membersHtml = familyMembers.filter(m => !m.movedOut).map(m => {
        const items = Object.entries(m.inventory)
            .filter(([n]) => !n.startsWith("💊") && !n.startsWith("🧴") && !n.startsWith("🧪") && !n.startsWith("🍬") && !n.startsWith("🧰"))
            .map(([n, q]) => `<li>• ${n}${q > 1 ? ` (${q}x)` : ""}</li>`);
        return `
            <div class="asset-owner-card">
                <h4>${m.avatar} ${m.name}</h4>
                <ul>${items.join("") || `<li>• ${isEn() ? "Empty" : "Kosong"}</li>`}</ul>
            </div>
        `;
    }).join("");
    container.innerHTML = houseHtml + membersHtml;
}

function buildFamilyCard(m) {
    const card = document.createElement("div");
    card.className = "family-card";
    card.dataset.id = m.id;
    card.innerHTML = `
        <div>
            <div class="char-speech-bubble"><span data-f="bubble"></span></div>
            <div class="char-avatar-circle"><span data-f="avatar"></span><span class="hobby-badge" data-f="hobby"></span></div>
            <h4 data-f="name"></h4>
            <small data-f="role" style="color:#90caf9;"></small>
            <div><span class="emotion-pill" data-f="emo"></span></div>
            <span class="sick-tag" data-f="sick">💊 <span data-f="med"></span> (<span class="sick-countdown" data-id="${m.id}"></span>s)</span>
            <span class="sick-tag" data-f="disab" style="background:#e65100;"></span>
        </div>
        <div class="mini-stats">
            <div data-f="ageRow"><span data-f="age"></span></div>
            <div><span data-f="funTxt"></span><div class="progress-bar"><div class="progress-fill fun" data-f="funBar"></div></div></div>
            <div data-f="boredRow"><span data-f="boredTxt"></span><div class="progress-bar"><div class="progress-fill boredom" data-f="boredBar"></div></div></div>
            <div><span data-f="healthTxt"></span><div class="progress-bar"><div class="progress-fill health" data-f="healthBar"></div></div></div>
            <div data-f="loveRow"><span data-f="loveTxt"></span><div class="progress-bar"><div class="progress-fill love" data-f="loveBar"></div></div></div>
        </div>
    `;
    card.addEventListener("click", () => openCharDetail(m.id));
    return card;
}

function updateFamilyCard(card, m) {
    const q = (f) => card.querySelector(`[data-f="${f}"]`);
    const setText = (f, tStr) => { const el = q(f); if (el.textContent !== tStr) el.textContent = tStr; };
    const pct = (v) => `${Math.max(0, Math.min(100, v))}%`;
    const emo = getEmotionState(m);

    card.classList.toggle("deceased-card", !!m.deceased);
    card.classList.toggle("depressed-card", !!m.depressed);
    card.classList.toggle("sick-warning", !!m.illness && !m.deceased);

    const pool = (isEn() && m.bubblePoolEn) ? m.bubblePoolEn : m.bubblePool;
    const bubble = m.deceased
        ? `🕊️ ${m.deathReason || (isEn() ? "Passed away." : "Telah tiada.")}`
        : (pool && pool.length > 0 ? pool[m.bubbleIndex % pool.length] : m.lastReaction);
    setText("bubble", `"${bubble}"`);
    setText("avatar", m.deceased ? "🪦" : m.avatar);
    setText("hobby", m.hobbyBadge || "");
    q("hobby").classList.toggle("hidden", m.deceased || m.isPet || m.graduated);
    setText("name", m.name);
    setText("role", (isEn() && m.roleEn) ? m.roleEn : m.role);
    const emoEl = q("emo");
    setText("emo", emo.label);
    emoEl.style.color = emo.color;

    const sick = !!m.illness && !m.deceased && !!m.sickStartedAt;
    q("sick").classList.toggle("hidden", !sick);
    if (sick) setText("med", m.illness.medName);

    const hasDisab = !m.isPet && m.disabilities && m.disabilities.length > 0;
    q("disab").classList.toggle("hidden", !hasDisab);
    if (hasDisab) setText("disab", isEn() ? `🦿 Injured (${m.disabilities.length})` : `🦿 Cacat (${m.disabilities.length})`);

    // Hewan: hanya tampilkan umur sekarang tanpa menampilkan umur maksimal!
    q("ageRow").classList.toggle("hidden", !(m.isPet || (m.isChild && !m.movedOut)));
    q("boredRow").classList.toggle("hidden", !!m.isPet);
    q("loveRow").classList.toggle("hidden", !!m.isPet);
    if (m.isPet) setText("age", isEn() ? `🎂 Age: ${m.age || 1} yrs • ${formatBirthday(m)}` : `🎂 Umur: ${m.age || 1} Thn • ${formatBirthday(m)}`);
    else if (m.isChild && !m.movedOut) setText("age", isEn() ? `🎂 Birthday: ${formatBirthday(m)}` : `🎂 Ulang tahun: ${formatBirthday(m)}`);

    setText("funTxt", `${t("char_fun_lbl")}: ${m.fun}%`);
    q("funBar").style.width = pct(m.fun);
    setText("healthTxt", `${t("char_health_lbl")}: ${m.health}%`);
    q("healthBar").style.width = pct(m.health);
    if (!m.isPet) {
        setText("boredTxt", `${t("char_bored_lbl")}: ${m.boredom}%`);
        q("boredBar").style.width = pct(m.boredom);
        setText("loveTxt", `${t("char_love_lbl")}: ${m.love}%`);
        q("loveBar").style.width = pct(m.love);
    }
}

function renderFamilyGrid() {
    const grid = document.getElementById("familyGrid");
    const visible = familyMembers.filter(m => !m.movedOut);
    const cards = Array.from(grid.children);
    const sameLayout = cards.length === visible.length && cards.every((el, i) => el.dataset.id === visible[i].id);

    if (!sameLayout) {
        grid.innerHTML = "";
        visible.forEach(m => grid.appendChild(buildFamilyCard(m)));
    }
    visible.forEach((m, i) => updateFamilyCard(grid.children[i], m));
    refreshSickCountdowns();
}

// === TOKO ADOPSI HEWAN ===
const petShopModal = document.getElementById("petShopModal");
document.getElementById("openPetShopBtn").addEventListener("click", () => {
    renderPetAdoptShop();
    petShopModal.classList.add("active");
});
document.getElementById("closePetShopBtn").addEventListener("click", () => {
    petShopModal.classList.remove("active");
});

function renderPetAdoptShop() {
    document.getElementById("petBalanceDisplay").textContent = balanceLabel();
    const adoptGrid = document.getElementById("petAdoptGrid");
    adoptGrid.innerHTML = "";

    petAdoptCatalog.forEach(pet => {
        const card = document.createElement("div");
        card.className = "gift-card";
        const petTitle = isEn() ? pet.nameEn : pet.name;
        const canAfford = cheatUnlimitedMoney || (balance >= 0 && balance >= pet.price && !cheatUnlimitedDebt);
        card.innerHTML = `
            <div>
                <h4>${pet.avatar} ${petTitle}</h4>
                <p class="gift-desc">${t("pet_desc")}</p>
            </div>
            <div class="gift-card-bottom">
                <span class="gift-price">$${pet.price}</span>
                <button class="buy-btn" ${!canAfford ? "disabled" : ""}>${t("pet_adopt_btn")}</button>
            </div>
        `;
        card.querySelector(".buy-btn").addEventListener("click", () => {
            if (!cheatUnlimitedMoney && (balance < 0 || balance < pet.price || cheatUnlimitedDebt)) return;
            if (!cheatUnlimitedMoney) balance -= pet.price;

            // Umur awal random & batas meninggal rahasia di sekitar +-2 tahun dari jangka hidup ideal
            const startAge = randInt(1, Math.max(2, Math.floor(pet.maxAge * 0.35)));
            const deathAge = Math.max(startAge + 2, pet.maxAge + randInt(-2, 2));

            familyMembers.push({
                id: `pet_${Date.now()}`,
                petCatalogId: pet.id,
                name: petTitle,
                role: "Hewan Peliharaan",
                roleEn: "Pet",
                age: startAge,
                birthMonth: Math.floor(Math.random() * 12),
                birthDay: 1 + Math.floor(Math.random() * 28),
                maxAge: pet.maxAge,
                deathAge,
                isChild: false, isPet: true, renamedOnce: false, graduated: false, movedOut: false, profession: null,
                avatar: pet.avatar, hobbyBadge: "🐾",
                trait: "Setia & lincah", traitEn: "Loyal & lively",
                hobby: "Bermain di rumah", hobbyEn: "Playing at home",
                likes: ["pet_ball", "pet_scratch", "pet_treat"], dislikes: [],
                fun: 85, health: 92,
                illness: null, sickStartedAt: null, sickElapsedPausedMs: 0,
                deceased: false, deathReason: "", inventory: {},
                bubblePool: [
                    `${pet.avatar} Mengibaskan ekor dengan gembira!`,
                    `${pet.avatar} Menunggu diajak bermain.`,
                    `${pet.avatar} Merasa nyaman di rumah ini.`
                ],
                bubblePoolEn: [
                    `${pet.avatar} Wags happily!`,
                    `${pet.avatar} Waiting to play with you.`,
                    `${pet.avatar} Feels cozy at home.`
                ],
                bubbleIndex: 0, lastReaction: `${pet.avatar} Senang sekali!`
            });

            if (pet.id === "pet_owl" && luckMultiplier >= 2) {
                showToast("🦉 MIDNIGHT OWL EASTER EGG!", isEn() ? "The lucky owl brought +$150!" : "Burung hantu membawa keberuntungan +$150!");
                if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += 150;
            }

            unlockBadge("adopt_pet");
            const alivePets = familyMembers.filter(m => m.isPet && !m.deceased).length;
            if (alivePets >= 3) unlockBadge("pet_lover");

            updateBalanceUI();
            renderPetAdoptShop();
            renderFamilyGrid();
        });
        adoptGrid.appendChild(card);
    });
}

// === DETAIL KARAKTER ===
const charDetailModal = document.getElementById("charDetailModal");
document.getElementById("closeCharDetailBtn").addEventListener("click", () => {
    charDetailModal.classList.remove("active");
    selectedCharId = null;
    renderFamilyGrid();
});

document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentGiftFilter = btn.getAttribute("data-cat");
        renderGiftCatalog();
    });
});

function openCharDetail(id) {
    selectedCharId = id;
    updateCharDetailView();
    refreshShopResetCountdowns();
    const member = familyMembers.find(m => m.id === id);
    if (member && member.isPet) renderAnimalSuppliesCatalog();
    else renderGiftCatalog();
    charDetailModal.classList.add("active");
}

function getItemNameById(id) {
    const found = familyCatalog.find(i => i.id === id) || petSuppliesCatalog.find(i => i.id === id);
    return found ? found.name : id;
}

document.getElementById("renameMemberBtn").addEventListener("click", () => {
    const member = familyMembers.find(m => m.id === selectedCharId);
    const input = document.getElementById("renameMemberInput");
    const newName = input.value.trim();
    if (!member || member.deceased || member.renamedOnce || !newName) return;

    member.name = newName;
    member.renamedOnce = true;
    input.value = "";

    const low = newName.toLowerCase();
    if (["bobby", "fischer", "optimus", "vincent", "leonathan"].some(k => low.includes(k))) {
        member.lastReaction = isEn() ? "♟️ That name sounds like a Grandmaster!" : "♟️ Nama itu terdengar seperti Grandmaster catur!";
        showToast("♟️ EASTER EGG", member.lastReaction);
    }

    unlockBadge("rename_member");
    updateCharDetailView();
    renderFamilyGrid();
    saveGameProgress();
});

function updateCharDetailView() {
    const m = familyMembers.find(item => item.id === selectedCharId);
    if (!m) return;

    const emo = getEmotionState(m);
    document.getElementById("detailAvatar").textContent = m.deceased ? "🪦" : m.avatar;
    document.getElementById("detailName").textContent = m.name;
    document.getElementById("detailRole").textContent = (isEn() && m.roleEn) ? m.roleEn : m.role;
    document.getElementById("detailTrait").textContent = (isEn() && m.traitEn) ? m.traitEn : m.trait;
    document.getElementById("detailHobby").textContent = (isEn() && m.hobbyEn) ? m.hobbyEn : m.hobby;
    document.getElementById("detailLikes").textContent = m.likes.map(getItemNameById).join(", ") || "-";
    document.getElementById("detailDislikes").textContent = m.dislikes.map(getItemNameById).join(", ") || "-";

    const renameBox = document.getElementById("renameMemberBox");
    const renameInput = document.getElementById("renameMemberInput");
    const renameBtn = document.getElementById("renameMemberBtn");
    if (!m.deceased) {
        renameBox.classList.remove("hidden");
        renameInput.disabled = m.renamedOnce;
        renameBtn.disabled = m.renamedOnce;
        renameInput.placeholder = m.renamedOnce ? t("rename_done_ph") : t("rename_ph");
        renameBtn.textContent = m.renamedOnce ? t("rename_done_btn") : t("rename_btn");
    } else {
        renameBox.classList.add("hidden");
    }

    const deathBox = document.getElementById("detailDeathReasonBox");
    if (m.deceased && m.deathReason) {
        deathBox.classList.remove("hidden");
        deathBox.innerHTML = `<strong>${isEn() ? "Cause:" : "Alasan Meninggal:"}</strong> ${m.deathReason}`;
    } else {
        deathBox.classList.add("hidden");
    }

    document.getElementById("detailBoredomRow").classList.toggle("hidden", m.isPet);
    document.getElementById("detailLoveRow").classList.toggle("hidden", m.isPet);
    document.getElementById("humanShopSection").classList.toggle("hidden", m.isPet);
    document.getElementById("animalShopSection").classList.toggle("hidden", !m.isPet);

    const disBox = document.getElementById("detailDisabilitiesBox");
    if (!m.isPet && m.disabilities && m.disabilities.length > 0) {
        disBox.classList.remove("hidden");
        disBox.innerHTML = `<strong>${isEn() ? "Injuries:" : "Cacat:"}</strong> ${m.disabilities.map(d => d.label).join(" • ")}`;
    } else {
        disBox.classList.add("hidden");
    }

    const depBox = document.getElementById("detailDepressionBox");
    if (!m.isPet && m.depressed && !m.deceased) {
        depBox.classList.remove("hidden");
        depBox.innerHTML = isEn()
            ? `<strong>Depression Recovery (${m.depressionStep}/3):</strong> Give 🧰 Medkit & favorite items until Happy ≥ 35%, Health ≥ 70%, Love ≥ 75%.`
            : `<strong>Pemulihan Depresi (${m.depressionStep}/3):</strong> Beri 🧰 P3K & item favorit hingga Senang ≥ 35%, Sehat ≥ 70%, Sayang ≥ 75%.`;
    } else {
        depBox.classList.add("hidden");
    }

    const medAlert = document.getElementById("detailMedicalAlert");
    if (m.illness && !m.deceased) {
        const sig = `${m.id}:${m.illness.id}:${isEn() ? "en" : "id"}`;
        if (medAlert.dataset.sig !== sig || medAlert.classList.contains("hidden")) {
            medAlert.dataset.sig = sig;
            const illName = isEn() && m.illness.nameEn ? m.illness.nameEn : m.illness.name;
            medAlert.innerHTML = isEn()
                ? `<strong>Illness: ${illName}</strong> — Cure: <strong>${m.illness.medName}</strong> (Left: <span class="sick-countdown" data-id="${m.id}"></span>s)`
                : `<strong>Sakit: ${illName}</strong> — Obat: <strong>${m.illness.medName}</strong> (Sisa: <span class="sick-countdown" data-id="${m.id}"></span>d)`;
        }
        medAlert.classList.remove("hidden");
        refreshSickCountdowns();
    } else {
        medAlert.classList.add("hidden");
        medAlert.dataset.sig = "";
    }

    document.getElementById("detailEmotionText").textContent = emo.label;
    document.getElementById("detailFunBar").style.width = `${Math.max(0, Math.min(100, m.fun))}%`;
    document.getElementById("detailFunVal").textContent = `${m.fun}%`;
    document.getElementById("detailHealthBar").style.width = `${m.health}%`;
    document.getElementById("detailHealthVal").textContent = `${m.health}%`;

    if (!m.isPet) {
        document.getElementById("detailBoredomBar").style.width = `${m.boredom}%`;
        document.getElementById("detailBoredomVal").textContent = `${m.boredom}%`;
        document.getElementById("detailLoveBar").style.width = `${m.love}%`;
        document.getElementById("detailLoveVal").textContent = `${m.love}%`;
    }

    document.getElementById("charReactionBox").textContent = `"${m.lastReaction}"`;
    const balLabel = balanceLabel();
    document.getElementById("modalBalanceDisplay").textContent = balLabel;
    document.getElementById("animalShopBalanceDisplay").textContent = balLabel;

    const ownedEl = document.getElementById("charOwnedList");
    const entries = Object.entries(m.inventory);
    ownedEl.innerHTML = entries.length === 0
        ? `<span class="short-note">${t("no_items")}</span>`
        : entries.map(([n, q]) => `<span class="owned-tag">${n}${q > 1 ? ` (${q}x)` : ""}</span>`).join("");
}

function renderAnimalSuppliesCatalog() {
    const container = document.getElementById("animalGiftCatalog");
    container.innerHTML = "";
    const pet = familyMembers.find(m => m.id === selectedCharId);
    if (!pet || !pet.isPet) return;

    petSuppliesCatalog.forEach(item => {
        const outOfStock = item.stock <= 0;
        const canAfford = cheatUnlimitedMoney || (balance >= 0 && balance >= item.price && !cheatUnlimitedDebt);
        const cannotBuy = pet.deceased || !canAfford || outOfStock;

        const card = document.createElement("div");
        card.className = "gift-card";
        card.innerHTML = `
            <div>
                <h4>${item.name}</h4>
                <p class="gift-desc">${isEn() ? item.descEn : item.desc}</p>
                <span class="stock-tag">${t("stock_lbl")} ${item.stock}</span>
            </div>
            <div class="gift-card-bottom">
                <span class="gift-price">$${item.price}</span>
                <button class="buy-btn" ${cannotBuy ? "disabled" : ""}>${outOfStock ? t("out_of_stock") : t("buy_btn")}</button>
            </div>
        `;
        card.querySelector(".buy-btn").addEventListener("click", () => {
            if (pet.deceased || item.stock <= 0) return;
            if (!cheatUnlimitedMoney && (balance < 0 || balance < item.price || cheatUnlimitedDebt)) return;

            if (!cheatUnlimitedMoney) balance -= item.price;
            item.stock -= 1;

            if (item.type === "obat_hewan") {
                if (pet.illness && pet.illness.id === item.cures) {
                    pet.illness = null;
                    pet.sickStartedAt = null;
                    pet.sickElapsedPausedMs = 0;
                    pet.health = Math.min(100, pet.health + 35);
                    pet.lastReaction = isEn() ? `${pet.avatar} Cured & playful again!` : `${pet.avatar} Sembuh & lincah kembali!`;
                    unlockBadge("healer");
                } else {
                    if (!cheatImmortalFamily) pet.health = Math.max(0, pet.health - 10);
                    pet.lastReaction = isEn() ? "Medicine did not match the illness." : "Obat hewan tidak sesuai keluhannya.";
                }
            } else {
                pet.inventory[item.name] = (pet.inventory[item.name] || 0) + 1;
                pet.fun = Math.min(100, pet.fun + 24);
                if (item.id === "pet_treat") pet.health = Math.min(100, pet.health + 15);
                pet.lastReaction = isEn() ? `${pet.avatar} Loved ${item.name}!` : `${pet.avatar} Suka ${item.name}!`;
            }

            updateBalanceUI();
            updateCharDetailView();
            renderAnimalSuppliesCatalog();
        });
        container.appendChild(card);
    });
}

function renderGiftCatalog() {
    const container = document.getElementById("charGiftCatalog");
    container.innerHTML = "";
    const member = familyMembers.find(m => m.id === selectedCharId);
    if (!member || member.isPet) return;

    const list = currentGiftFilter === "all"
        ? familyCatalog
        : familyCatalog.filter(i => i.category === currentGiftFilter);

    list.forEach(item => {
        const outOfStock = item.stock <= 0;
        const canAfford = cheatUnlimitedMoney || (balance >= 0 && balance >= item.price && !cheatUnlimitedDebt);
        const cannotBuy = member.deceased || !canAfford || outOfStock;

        const card = document.createElement("div");
        card.className = "gift-card";
        card.innerHTML = `
            <div>
                <h4>${item.name}</h4>
                <p class="gift-desc">${isEn() ? item.descEn : item.desc}</p>
                <span class="stock-tag">${t("stock_lbl")} ${item.stock}</span>
            </div>
            <div class="gift-card-bottom">
                <span class="gift-price">$${item.price}</span>
                <button class="buy-btn" ${cannotBuy ? "disabled" : ""}>${outOfStock ? t("out_of_stock") : t("buy_btn")}</button>
            </div>
        `;
        card.querySelector(".buy-btn").addEventListener("click", () => buyGiftForMember(item));
        container.appendChild(card);
    });
}

function buyGiftForMember(item) {
    const m = familyMembers.find(itemM => itemM.id === selectedCharId);
    if (!m || m.deceased || m.isPet || item.stock <= 0) return;
    if (!cheatUnlimitedMoney && (balance < 0 || balance < item.price || cheatUnlimitedDebt)) return;

    if (!cheatUnlimitedMoney) balance -= item.price;
    item.stock -= 1;
    unlockBadge("first_gift");

    if (item.category === "obat") {
        const matchesIllness = m.illness && (item.id === m.illness.requiredMed || item.cures === m.illness.id || item.cures === "ALL");
        const matchesSideEffect = !m.illness && item.cures === "ALL";

        if (matchesIllness || matchesSideEffect) {
            m.health = Math.min(100, m.health + item.healthBoost);
            m.fun = Math.min(100, m.fun + item.funBoost);
            m.love = Math.min(100, m.love + item.loveBoost);
            m.illness = null;
            m.sickStartedAt = null;
            m.sickElapsedPausedMs = 0;
            m.lastReaction = isEn() ? `${item.name} worked and cured them!` : `Obat ${item.name} tepat & menyembuhkan!`;
            unlockBadge("healer");
        } else if (!cheatImmortalFamily) {
            const side = wrongMedSideEffects[Math.floor(Math.random() * wrongMedSideEffects.length)];
            m.illness = side;
            if (!m.sickStartedAt) {
                m.sickStartedAt = Date.now();
                m.sickElapsedPausedMs = 0;
            }
            notifyMemberSick(m);
            m.health = Math.max(0, m.health - 12);
            m.fun = Math.max(-25, m.fun - 10);
            m.lastReaction = isEn() ? `Wrong medicine! Got ${side.nameEn}.` : `Salah obat! Terkena ${side.name}.`;
            if (m.health <= 0) inflictDisabilityOrDeath(m);
        }
    } else if (item.category === "rumah") {
        familyHouseAssets.push(`${item.name} (${m.name})`);
        m.fun = Math.min(100, m.fun + item.funBoost);
        m.love = Math.min(100, m.love + item.loveBoost);
        m.lastReaction = isEn() ? `New property ${item.name} acquired!` : `Aset ${item.name} bertambah!`;
    } else {
        m.inventory[item.name] = (m.inventory[item.name] || 0) + 1;
        if (m.inventory[item.name] >= 2) unlockBadge("collector_dup");

        if (m.likes.includes(item.id)) {
            m.fun = Math.min(100, m.fun + item.funBoost + 12);
            m.boredom = Math.max(0, m.boredom - 18);
            m.love = Math.min(100, m.love + item.loveBoost + 8);
            m.lastReaction = isEn() ? `Loved ${item.name}! ❤️` : `Suka ${item.name}! ❤️`;
        } else if (m.dislikes.includes(item.id)) {
            m.fun = Math.max(-25, m.fun - 10);
            m.love = Math.max(0, m.love - 7);
            m.lastReaction = isEn() ? `Not a fan of ${item.name}.` : `Kurang suka ${item.name}.`;
        } else {
            m.fun = Math.min(100, m.fun + item.funBoost);
            m.boredom = Math.max(0, m.boredom - 10);
            m.love = Math.min(100, m.love + item.loveBoost);
            m.lastReaction = isEn() ? `Thanks for ${item.name}!` : `Makasih ${item.name}!`;
        }
    }

    if (m.depressed && m.fun >= 35 && m.health >= 70 && m.love >= 75) {
        m.depressed = false;
        m.depressionStep = 0;
        m.lastReaction = isEn() ? "Recovered from depression." : "Pulih dari depresi.";
        unlockBadge("survivor_depression");
        updateSirenState();
    } else if (m.depressed && m.fun >= 15 && m.health >= 55 && m.depressionStep < 3) {
        m.depressionStep += 1;
    }

    updateBalanceUI();
    updateCharDetailView();
}

// === DARK-WEB (HARGA PASARAN, RESPON BERVARIASI, & PEMBATALAN PENJUALAN JIKA MAKSA HARGA) ===
const darkWebModal = document.getElementById("darkWebModal");
const dwTargetSelect = document.getElementById("dwTargetSelect");
const dwMarketRef = document.getElementById("dwMarketRef");
const dwPriceInput = document.getElementById("dwPriceInput");
const dwPitchInput = document.getElementById("dwPitchInput");
const dwLogBox = document.getElementById("dwLogBox");
const dwCounterActions = document.getElementById("dwCounterActions");

const DW_MEMBER_RANGES = {
    kakak_cewek: [1500, 2000],
    kakak_cowok: [1200, 1650],
    adik_cowok:  [700,  1000],
    mama:        [1400, 2500]
};

function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

function getRolledPrice(key, min, max) {
    const existing = dwRolledPrices[key];
    if (existing && existing >= min && existing <= max) return existing;
    const val = randInt(min, max);
    dwRolledPrices[key] = val;
    return val;
}

function pickVariedReply(poolKey, templates, vars) {
    let idx = Math.floor(Math.random() * templates.length);
    if (templates.length > 1 && dwLastReplyIdx[poolKey] === idx) {
        idx = (idx + 1 + Math.floor(Math.random() * (templates.length - 1))) % templates.length;
    }
    dwLastReplyIdx[poolKey] = idx;
    let msg = templates[idx];
    Object.keys(vars).forEach(k => {
        msg = msg.replace(new RegExp(`\\{${k}\\}`, "g"), vars[k]);
    });
    return msg;
}

const DW_REPLIES = {
    id: {
        unclear: [
            "Bicara yang tegas dan jelas! Gunakan kata penawaran seperti 'jual', 'tawar', 'harga', atau 'deal' kalau mau berbisnis di sini.",
            "Kalimatmu berputar-putar dan mencurigakan. Sebutkan niatmu menjual atau menegosiasikan harga secara langsung.",
            "Aku bukan tukang tebak pikiran. Pakai bahasa transaksi yang jelas sebelum kupasang harga.",
            "Pesanmu tidak terbaca seperti penawaran bisnis. Katakan dengan gamblang kalau kamu ingin menjual barang itu."
        ],
        accept: [
            "Harga ${asked} untuk {label} masih masuk akal di pasar gelap malam ini. Uang langsung kukirim, transaksi selesai.",
            "Kamu tahu cara menjaga harga tetap realistis. Aku ambil {label} di angka ${asked} tanpa banyak tanya.",
            "Penawaran yang cerdas untuk {label}. Di kisaran pasar sekitar ${market}, angka ${asked} langsung kuterima. Deal!",
            "Baiklah, ${asked} untuk {label} terdengar cukup adil bagiku. Dana sudah cair ke akunmu."
        ],
        counter: [
            "Kamu pikir aku pemain baru? Meminta ${asked} untuk {label} itu kelewat tinggi dibanding harga pasarnya (${range}). Aku berani menawar balik di angka ${counter}.",
            "Angka ${asked} terlalu mencekik untuk {label}. Dengan kondisi pasar sekarang (${range}), tawaran paling masuk akal dariku adalah ${counter}. Ambil atau tinggalkan?",
            "Jangan bercanda dengan harga ${asked} untuk {label}. Pembeli di jalur ini tidak akan mau membayar setinggi itu; aku bisa naikkan mentok di ${counter}.",
            "Harga ${asked} jauh di atas standar pasar ({range}) untuk {label}! Kalau kamu serius butuh uang cepat, aku siap bayar ${counter} sekarang juga.",
            "Terlalu mahal! {label} di pasaran hanya berputar di kisaran ${range}, bukan ${asked}. Bagaimana kalau kita tutup di harga ${counter}?"
        ],
        reject: [
            "Angka ${asked} untuk {label} benar-benar tidak masuk akal! Nilai pasarnya saja cuma sekitar ${range}. Jangan buang-buang waktuku dengan harga khayalan seperti itu.",
            "Kamu serius mematok ${asked} untuk {label}? Di pasar gelap mana pun barang dengan acuan ${range} tidak akan laku semahal itu. Penawaran kutolak mentah-mentah!",
            "Hargamu (${asked}) terlalu gila dan jauh melampaui batas wajar ${range}. Kembalilah kalau sudah sadar harga pasar {label} yang sebenarnya.",
            "Ini penghinaan buat pembeli berpengalaman. {label} hanya bernilai sekitar ${range}, bukan ${asked}. Cari pembeli lain kalau berani pasang harga segitu!"
        ],
        cancel_forced: [
            "Cukup! Kamu terus-terusan memaksa menaikkan harga untuk {label}. Aku membatalkan pembelian {label} secara permanen dari meja negosiasi!",
            "Kesabaranku habis. Karena kamu terus memaksakan harga tak masuk akal, transaksi {label} resmi DIBATALKAN dan tidak akan kuterima lagi!",
            "Selesai! Negosiasi {label} kuputus sekarang juga karena kamu terlalu serakah memaksa harga tinggi!"
        ],
        cancel: [
            "Baiklah, kalau tawaran kami tidak cocok, bawa kembali barangmu sebelum jaringan ini memutus koneksi.",
            "Transaksi dibatalkan. Lain kali bawa harga yang lebih realistis untuk pasar ini."
        ]
    },
    en: {
        unclear: [
            "Speak clearly and state your business! Use real trading terms like 'sell', 'offer', 'price', or 'deal' if you want a quote.",
            "Your pitch is way too vague for this network. Tell me straight what price you want to sell or negotiate.",
            "I don't have time for riddles. Make a clear sales offer before I close this channel.",
            "That doesn't sound like a proper offer. State clearly that you're selling and name a sensible price."
        ],
        accept: [
            "${asked} for {label} fits well within tonight's street value. Transferring the funds now—consider it sold.",
            "You know how to price things fairly. I'll take {label} right now for ${asked}, no further questions.",
            "A clean, realistic offer for {label}. Compared to the going rate around ${market}, ${asked} works for me. Deal.",
            "Alright, ${asked} for {label} is reasonable enough. The money is hitting your balance as we speak."
        ],
        counter: [
            "Do I look born yesterday? Asking ${asked} for {label} is way above the market range (${range}). Best I can counter with is ${counter}.",
            "${asked} is far too steep for {label}. Given the current going rate (${range}), my realistic counter-offer is ${counter}. Take it or leave it.",
            "Come on, ${asked} for {label} is wishful thinking. Nobody on this market pays that markup—I'll offer ${counter}, final check.",
            "You're overcharging badly at ${asked} when {label} sits around ${range}! If you actually want fast cash, I'll pay ${counter} right now.",
            "Way overpriced! {label} trades around ${range}, nowhere near ${asked}. How about we close the deal at ${counter}?"
        ],
        reject: [
            "Asking ${asked} for {label} is completely out of touch with reality! Its street range is ${range}. Stop wasting my time with fantasy numbers.",
            "Are you kidding me with ${asked} for {label}? Nowhere on the black market does something worth ${range} go for that much. Hard pass!",
            "Your asking price of ${asked} is ridiculously inflated beyond the ${range} market value. Come back when you're ready to talk real numbers.",
            "That price is an insult to any serious broker. {label} is only worth around ${range}, not ${asked}. Offer rejected!"
        ],
        cancel_forced: [
            "Enough! You keep forcing outrageous prices for {label}. I am permanently cancelling any purchase of {label} from this room!",
            "My patience is gone. Because you keep pushing greedy prices, the {label} deal is CANCELLED and blacklisted!",
            "Done! I'm shutting down negotiations for {label} right now—find another buyer if you're going to be this greedy!"
        ],
        cancel: [
            "Suit yourself. Take your goods elsewhere before this encrypted room times out.",
            "Offer dropped. Come back when you understand how real dark-web pricing works."
        ]
    }
};

document.getElementById("langIdBtn").addEventListener("click", () => {
    dwLang = "id";
    document.getElementById("langIdBtn").classList.add("active");
    document.getElementById("langEnBtn").classList.remove("active");
});

document.getElementById("langEnBtn").addEventListener("click", () => {
    dwLang = "en";
    document.getElementById("langEnBtn").classList.add("active");
    document.getElementById("langIdBtn").classList.remove("active");
});

function appendDwLog(cls, text) {
    const div = document.createElement("div");
    div.className = `dw-msg ${cls}`;
    div.textContent = text;
    dwLogBox.appendChild(div);
    dwLogBox.scrollTop = dwLogBox.scrollHeight;
}

function getSellableTargets() {
    const list = [];
    familyHouseAssets.forEach((h, idx) => {
        let price = 500;
        if (h.includes("Kavling")) {
            const cat = familyCatalog.find(c => c.id === "aset_kavling");
            price = cat ? cat.price : 400;
        } else if (h.includes("Liburan")) {
            const cat = familyCatalog.find(c => c.id === "aset_villa");
            price = cat ? cat.price : 900;
        }
        const key = `house::${idx}`;
        if (!dwCancelledTargets.has(key)) {
            list.push({ key, label: h, marketPrice: price, minPrice: Math.round(price * 0.85), maxPrice: Math.round(price * 1.1), type: "house", idx });
        }
    });

    familyMembers.filter(m => !m.movedOut).forEach(m => {
        Object.entries(m.inventory).forEach(([name, qty]) => {
            if (qty > 0) {
                const key = `item::${m.id}::${name}`;
                if (dwCancelledTargets.has(key)) return;
                const cat = familyCatalog.find(c => c.name === name) || petSuppliesCatalog.find(p => p.name === name);
                const price = cat ? cat.price : 25;
                list.push({
                    key,
                    label: `${name} (${qty}x)`,
                    marketPrice: price,
                    minPrice: Math.max(5, Math.round(price * 0.8)),
                    maxPrice: Math.round(price * 1.1),
                    type: "item",
                    charId: m.id,
                    name
                });
            }
        });

        if (!m.deceased) {
            const key = `member::${m.id}`;
            if (dwCancelledTargets.has(key)) return;
            if (m.isPet) {
                const petCat = petAdoptCatalog.find(p => p.id === m.petCatalogId || p.avatar === m.avatar);
                const price = petCat ? petCat.price : 55;
                list.push({
                    key,
                    label: m.name,
                    marketPrice: price,
                    minPrice: Math.max(10, Math.round(price * 0.85)),
                    maxPrice: Math.round(price * 1.1),
                    type: "member",
                    charId: m.id
                });
            } else {
                const range = DW_MEMBER_RANGES[m.id] || [1000, 1500];
                const rolled = getRolledPrice(key, range[0], range[1]);
                list.push({
                    key,
                    label: m.name,
                    marketPrice: rolled,
                    minPrice: range[0],
                    maxPrice: range[1],
                    isFamilyHuman: true,
                    type: "member",
                    charId: m.id
                });
            }
        }
    });
    return list;
}

function formatDwMarketRef(target) {
    if (!target) return "-";
    if (target.isFamilyHuman) {
        return `${t("dw_ref_prefix")} $${target.minPrice.toLocaleString("en-US")} - $${target.maxPrice.toLocaleString("en-US")} (~$${target.marketPrice.toLocaleString("en-US")})`;
    }
    return `${t("dw_ref_prefix")} ~$${target.marketPrice.toLocaleString("en-US")}`;
}

function populateDarkWebTargets() {
    const targets = getSellableTargets();
    dwTargetSelect.innerHTML = "";
    if (targets.length === 0) {
        dwTargetSelect.innerHTML = `<option value="">${isEn() ? "Empty / Cancelled" : "Kosong / Dibatalkan"}</option>`;
        dwMarketRef.textContent = "-";
        return;
    }
    targets.forEach(tObj => {
        const opt = document.createElement("option");
        opt.value = tObj.key;
        opt.textContent = tObj.label;
        dwTargetSelect.appendChild(opt);
    });
    dwMarketRef.textContent = formatDwMarketRef(targets[0]);
}

dwTargetSelect.addEventListener("change", () => {
    const chosen = getSellableTargets().find(tObj => tObj.key === dwTargetSelect.value);
    dwMarketRef.textContent = formatDwMarketRef(chosen);
});

function canUseDarkWebNow() {
    return cheatTorBrowser || (!cheatUnlimitedMoney && (balance <= DARKWEB_DEBT_THRESHOLD || cheatUnlimitedDebt));
}

function openDarkWebModal() {
    if (!cheatTorBrowser && (cheatUnlimitedMoney || (balance > DARKWEB_DEBT_THRESHOLD && !cheatUnlimitedDebt))) return;
    pendingCounterOffer = null;
    dwRolledPrices = {};
    dwCounterActions.classList.add("hidden");
    populateDarkWebTargets();
    darkWebModal.classList.add("active");
    unlockBadge("darkweb_entry");
    refreshAudioMood();
}

document.getElementById("toggleDarkWebBtn").addEventListener("click", openDarkWebModal);
document.getElementById("closeDarkWebBtn").addEventListener("click", () => {
    darkWebModal.classList.remove("active");
    refreshAudioMood();
});

function isOfferSpeechClear(pitch, lang) {
    const lower = pitch.toLowerCase().trim();
    if (lower.length < 5) return false;
    const words = lower.split(/\s+/).filter(Boolean);
    if (words.length < 2) return false;
    const pool = lang === "en"
        ? ["sell", "offer", "price", "take", "buy", "deal", "nego", "let go", "condition", "worth", "give"]
        : ["jual", "tawar", "harga", "ambil", "beli", "deal", "nego", "kasih", "lepas", "kondisi", "bayar"];
    return pool.some(w => lower.includes(w));
}

function finalizeDarkWebSale(offerObj, finalPrice) {
    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += finalPrice;
    if (offerObj.type === "house") {
        familyHouseAssets.splice(offerObj.idx, 1);
    } else if (offerObj.type === "item") {
        const m = familyMembers.find(x => x.id === offerObj.charId);
        if (m && m.inventory[offerObj.name]) {
            m.inventory[offerObj.name] -= 1;
            if (m.inventory[offerObj.name] <= 0) delete m.inventory[offerObj.name];
        }
    } else if (offerObj.type === "member") {
        const m = familyMembers.find(x => x.id === offerObj.charId);
        if (m) killMemberWithReason(m, isEn() ? "Vanished after being sold on the dark web." : "Hilang setelah dijual di pasar gelap.");
    }

    appendDwLog("system", isEn()
        ? `Deal sealed at $${finalPrice.toLocaleString("en-US")} for ${offerObj.label}.`
        : `Deal selesai di harga $${finalPrice.toLocaleString("en-US")} untuk ${offerObj.label}.`);
    pendingCounterOffer = null;
    dwCounterActions.classList.add("hidden");
    populateDarkWebTargets();
    updateBalanceUI();
    unlockBadge("darkweb_deal");
}

document.getElementById("dwSubmitOfferBtn").addEventListener("click", () => {
    if (!cheatTorBrowser && (cheatUnlimitedMoney || (balance > DARKWEB_DEBT_THRESHOLD && !cheatUnlimitedDebt))) return;
    const chosen = getSellableTargets().find(tObj => tObj.key === dwTargetSelect.value);
    const asked = parseInt(dwPriceInput.value, 10);
    const pitch = dwPitchInput.value.trim();

    if (!chosen || isNaN(asked) || asked <= 0) return;

    const pack = DW_REPLIES[dwLang] || DW_REPLIES.id;
    const rangeTxt = chosen.isFamilyHuman
        ? `$${chosen.minPrice.toLocaleString("en-US")}–$${chosen.maxPrice.toLocaleString("en-US")}`
        : `~$${chosen.marketPrice.toLocaleString("en-US")}`;

    if (!isOfferSpeechClear(pitch, dwLang)) {
        appendDwLog("player", `[${dwLang.toUpperCase()}] $${asked.toLocaleString("en-US")} — "${pitch}"`);
        appendDwLog("broker", pickVariedReply("unclear", pack.unclear, {}));
        return;
    }

    appendDwLog("player", `[${dwLang.toUpperCase()}] $${asked.toLocaleString("en-US")} — "${pitch}"`);

    const acceptCeiling = chosen.isFamilyHuman ? chosen.marketPrice : Math.round(chosen.marketPrice * 1.02);
    const counterCeiling = chosen.isFamilyHuman ? Math.round(chosen.maxPrice * 1.45) : Math.round(chosen.marketPrice * 1.65);

    if (asked <= acceptCeiling) {
        appendDwLog("broker", pickVariedReply("accept", pack.accept, {
            asked: asked.toLocaleString("en-US"),
            label: chosen.label,
            market: chosen.marketPrice.toLocaleString("en-US")
        }));
        finalizeDarkWebSale(chosen, asked);
        return;
    }

    // Catat pemaksaan harga tinggi -> bila 3x memaksa, toko Dark-Web MEMBATALKAN penjualan barang ini!
    dwTargetStrikes[chosen.key] = (dwTargetStrikes[chosen.key] || 0) + 1;
    if (dwTargetStrikes[chosen.key] >= 3) {
        dwCancelledTargets.add(chosen.key);
        pendingCounterOffer = null;
        dwCounterActions.classList.add("hidden");
        appendDwLog("broker", pickVariedReply("cancel_forced", pack.cancel_forced, { label: chosen.label }));
        populateDarkWebTargets();
        return;
    }

    if (asked <= counterCeiling) {
        const counter = chosen.isFamilyHuman
            ? randInt(chosen.minPrice, Math.min(chosen.maxPrice, chosen.marketPrice + Math.round((chosen.maxPrice - chosen.minPrice) * 0.4)))
            : Math.max(5, randInt(chosen.minPrice, chosen.marketPrice));
        pendingCounterOffer = { target: chosen, counterPrice: counter };
        appendDwLog("broker", pickVariedReply("counter", pack.counter, {
            asked: asked.toLocaleString("en-US"),
            label: chosen.label,
            range: rangeTxt,
            counter: counter.toLocaleString("en-US")
        }));
        dwCounterActions.classList.remove("hidden");
    } else {
        appendDwLog("broker", pickVariedReply("reject", pack.reject, {
            asked: asked.toLocaleString("en-US"),
            label: chosen.label,
            range: rangeTxt
        }));
    }
});

document.getElementById("dwAcceptCounterBtn").addEventListener("click", () => {
    if (!pendingCounterOffer) return;
    finalizeDarkWebSale(pendingCounterOffer.target, pendingCounterOffer.counterPrice);
});

document.getElementById("dwRejectCounterBtn").addEventListener("click", () => {
    const pack = DW_REPLIES[dwLang] || DW_REPLIES.id;
    if (pendingCounterOffer) {
        const key = pendingCounterOffer.target.key;
        dwTargetStrikes[key] = (dwTargetStrikes[key] || 0) + 1;
        if (dwTargetStrikes[key] >= 3) {
            dwCancelledTargets.add(key);
            appendDwLog("broker", pickVariedReply("cancel_forced", pack.cancel_forced, { label: pendingCounterOffer.target.label }));
            pendingCounterOffer = null;
            dwCounterActions.classList.add("hidden");
            populateDarkWebTargets();
            return;
        }
    }
    pendingCounterOffer = null;
    dwCounterActions.classList.add("hidden");
    appendDwLog("broker", pickVariedReply("cancel", pack.cancel, {}));
});

// === NAVIGASI MODE GAME ===
document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        if (isPlaying || isGamePaused()) return;
        document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".game-panel").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(btn.getAttribute("data-target")).classList.add("active");
    });
});

function clampBet(val, minVal = 5) {
    const num = parseInt(val, 10);
    if (isNaN(num) || num < minVal) return minVal;
    return Math.min(MAX_BET, num);
}
window.clampBet = clampBet;

document.querySelectorAll(".bet-controls").forEach(box => {
    const input = box.querySelector("input");
    const minVal = parseInt(box.dataset.min, 10) || 5;
    box.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        let value = clampBet(input.value, minVal);
        if (btn.dataset.step) value = clampBet(value + parseInt(btn.dataset.step, 10), minVal);
        else if (btn.dataset.bet === "max") value = MAX_BET;
        else if (btn.dataset.bet) value = clampBet(btn.dataset.bet, minVal);
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
});

function setMessage(el, text, kind = "") {
    el.textContent = text;
    el.className = "message" + (kind ? " " + kind : "");
}

// === SLOT ===
const symbols = ["🍒", "🍋", "🍊", "🍇", "⭐", "7️⃣"];
const reels = document.getElementById("reels");
const slotMessage = document.getElementById("slotMessage");
const spinBtn = document.getElementById("spinBtn");
const gambleBtn = document.getElementById("gambleBtn");

spinBtn.addEventListener("click", spin);
gambleBtn.addEventListener("click", gambleHouse);

function randomSymbol() {
    return symbols[Math.floor(Math.random() * symbols.length)];
}

function updateGambleButton() {
    const show = !cheatUnlimitedMoney && (balance <= -100 || cheatUnlimitedDebt);
    gambleBtn.style.display = show ? "block" : "none";
}

function gambleHouse() {
    if (isGamePaused() || cheatUnlimitedMoney) return;
    if (!cheatUnlimitedDebt) balance += 280;
    if (familyHouseAssets.length > 0) familyHouseAssets.shift();
    unlockBadge("pawn_house");
    setMessage(slotMessage, isEn() ? "House pawned (+$280)." : "Rumah digadaikan (+$280).");
    updateBalanceUI();
}

function spin() {
    if (!isLoggedIn || isPlaying || isGamePaused()) return;
    isPlaying = true;
    spinBtn.disabled = true;
    unlockBadge("first_spin");

    const bet = clampBet(document.getElementById("slotBetInput").value, 5);
    document.getElementById("slotBetInput").value = bet;

    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance -= bet;
    updateBalanceUI();
    setMessage(slotMessage, isEn() ? "Spinning..." : "Memutar...");

    const reelEls = reels.querySelectorAll(".reel");
    reelEls.forEach(r => r.classList.add("spinning"));

    const interval = setInterval(() => {
        if (isGamePaused()) return;
        reelEls.forEach(r => (r.textContent = randomSymbol()));
        GameAudio.spinTick();
    }, 90);

    setTimeout(() => {
        clearInterval(interval);
        reelEls.forEach(r => r.classList.remove("spinning"));

        let r1 = randomSymbol();
        let r2 = randomSymbol();
        let r3 = randomSymbol();

        if (cheatAlwaysWin) {
            r1 = r2 = r3 = "7️⃣";
        } else if (cheatUnlucky) {
            if (r1 === r2 && r2 === r3) {
                const others = symbols.filter(s => s !== r1);
                r3 = others[Math.floor(Math.random() * others.length)];
            }
        } else if (luckMultiplier > 1 && !(r1 === r2 && r2 === r3)) {
            const boostChance = Math.min(0.85, (luckMultiplier - 1) * 0.09);
            if (Math.random() < boostChance) {
                const chosen = luckMultiplier >= 5 && Math.random() < 0.45 ? "7️⃣" : r1;
                r1 = r2 = r3 = chosen;
            }
        }

        reelEls[0].textContent = r1;
        reelEls[1].textContent = r2;
        reelEls[2].textContent = r3;

        if (r1 === r2 && r2 === r3) {
            const mult = r1 === "7️⃣" ? 8 : (r1 === "⭐" ? 5 : 3);
            const winnings = bet * mult;
            if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += winnings;
            setMessage(slotMessage, `JACKPOT (${mult}x) +$${winnings}!`, "win");
            unlockBadge("big_win");
            if (r1 === "7️⃣") unlockBadge("jackpot_777");
            checkLuckEasterEgg(true);
            GameAudio.win();
        } else {
            setMessage(slotMessage, isEn() ? `Lost -$${bet}` : `Kalah -$${bet}`, "lose");
            GameAudio.lose();
        }

        isPlaying = false;
        spinBtn.disabled = false;
        updateBalanceUI();
    }, 1200);
}

// === COIN FLIP ===
const COIN_WIN_CHANCE = 0.20;
const coinEl = document.getElementById("coin");
const coinMessage = document.getElementById("coinMessage");
const btnHeads = document.getElementById("btnHeads");
const btnTails = document.getElementById("btnTails");

btnHeads.addEventListener("click", () => playCoinFlip("HEADS"));
btnTails.addEventListener("click", () => playCoinFlip("TAILS"));

function setCoinFace(face, label) {
    const icon = coinEl.querySelector(".coin-icon");
    const text = coinEl.querySelector(".coin-label");
    if (face === "HEADS") { icon.textContent = "👑"; text.textContent = "HEADS"; }
    else if (face === "TAILS") { icon.textContent = "🦅"; text.textContent = "TAILS"; }
    else { icon.textContent = "🪙"; text.textContent = label || t("coin_pick"); }
}

function playCoinFlip(choice) {
    if (!isLoggedIn || isPlaying || isGamePaused()) return;
    const bet = clampBet(document.getElementById("coinBet").value, 5);
    document.getElementById("coinBet").value = bet;

    isPlaying = true;
    btnHeads.disabled = true;
    btnTails.disabled = true;

    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance -= bet;
    updateBalanceUI();
    setMessage(coinMessage, isEn() ? "Flipping coin..." : "Melempar koin...");
    coinEl.classList.add("flipping");
    setCoinFace(null, "...");
    GameAudio.spinTick();

    setTimeout(() => {
        coinEl.classList.remove("flipping");
        const effChance = cheatAlwaysWin ? 1 : (cheatUnlucky ? 0 : Math.min(0.95, COIN_WIN_CHANCE * luckMultiplier));
        const isWin = Math.random() < effChance;
        const result = isWin ? choice : (choice === "HEADS" ? "TAILS" : "HEADS");
        setCoinFace(result);

        if (isWin) {
            const winAmt = Math.round(bet * 1.8);
            if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += winAmt;
            setMessage(coinMessage, isEn() ? `${result}! Won (1.8x) +$${winAmt}` : `${result}! Menang stabil (1.8x) +$${winAmt}`, "win");
            if (winAmt >= 50) unlockBadge("big_win");
            checkLuckEasterEgg(winAmt >= 100);
            GameAudio.win();
        } else {
            setMessage(coinMessage, isEn() ? `${result}. Lost -$${bet}` : `${result}. Kalah -$${bet}`, "lose");
            GameAudio.lose();
        }

        isPlaying = false;
        btnHeads.disabled = false;
        btnTails.disabled = false;
        updateBalanceUI();
    }, 1100);
}

// === DICE (NERF: 30% KESEMPATAN MENANG, HADIAH 2x) ===
const DICE_WIN_CHANCE = 0.30;
const PIP_MAP = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die1El = document.getElementById("die1");
const die2El = document.getElementById("die2");
const diceMessage = document.getElementById("diceMessage");
const btnLow = document.getElementById("btnLow");
const btnHigh = document.getElementById("btnHigh");

function renderDie(el, n) {
    const pips = PIP_MAP[n];
    el.dataset.value = n;
    el.setAttribute("aria-label", `Dadu ${n}`);
    el.innerHTML = Array.from({ length: 9 }, (_, i) => `<i${pips.includes(i) ? ' class="pip"' : ""}></i>`).join("");
}
renderDie(die1El, 1);
renderDie(die2El, 6);

btnLow.addEventListener("click", () => playDice("LOW"));
btnHigh.addEventListener("click", () => playDice("HIGH"));

function rollPairMatching(condFn) {
    const valid = [];
    for (let a = 1; a <= 6; a++) {
        for (let b = 1; b <= 6; b++) {
            if (condFn(a + b)) valid.push([a, b]);
        }
    }
    return valid[Math.floor(Math.random() * valid.length)] || [3, 4];
}

function playDice(choice) {
    if (!isLoggedIn || isPlaying || isGamePaused()) return;
    const bet = clampBet(document.getElementById("diceBet").value, 5);
    document.getElementById("diceBet").value = bet;

    isPlaying = true;
    btnLow.disabled = true;
    btnHigh.disabled = true;

    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance -= bet;
    updateBalanceUI();
    setMessage(diceMessage, isEn() ? "Rolling dice..." : "Mengocok dadu...");

    die1El.classList.add("rolling");
    die2El.classList.add("rolling");

    const interval = setInterval(() => {
        if (isGamePaused()) return;
        renderDie(die1El, Math.floor(Math.random() * 6) + 1);
        renderDie(die2El, Math.floor(Math.random() * 6) + 1);
        GameAudio.spinTick();
    }, 95);

    setTimeout(() => {
        clearInterval(interval);
        die1El.classList.remove("rolling");
        die2El.classList.remove("rolling");

        const effChance = cheatAlwaysWin ? 1 : (cheatUnlucky ? 0 : Math.min(0.95, DICE_WIN_CHANCE * luckMultiplier));
        const isWin = Math.random() < effChance;

        const [d1, d2] = isWin
            ? rollPairMatching(tot => (choice === "LOW" ? tot < 7 : tot > 7))
            : rollPairMatching(tot => (choice === "LOW" ? tot >= 7 : tot <= 7));
        const total = d1 + d2;

        renderDie(die1El, d1);
        renderDie(die2El, d2);

        if (isWin) {
            const winAmt = Math.round(bet * 2.0);
            if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += winAmt;
            setMessage(diceMessage, isEn() ? `Total ${total}! Won (2x) +$${winAmt}` : `Total ${total}! Menang (2x) +$${winAmt}`, "win");
            if (winAmt >= 50) unlockBadge("big_win");
            checkLuckEasterEgg(winAmt >= 100);
            GameAudio.win();
        } else {
            setMessage(diceMessage, isEn() ? `Total ${total}. Lost -$${bet}` : `Total ${total}. Kalah -$${bet}`, "lose");
            GameAudio.lose();
        }

        isPlaying = false;
        btnLow.disabled = false;
        btnHigh.disabled = false;
        updateBalanceUI();
    }, 1100);
}

// === GERBANG: EARN MORE OR ENOUGH ===
// Bayar modal (min $100, maks $1000) -> mulai di Gate 0 -> coba tembus Gate 1, 2, 3, ...
// Setiap gate yang ditembus menambah hadiah ke "pot". Pemain bisa CUKUP (ambil pot) atau LANJUT.
// Kalau gagal di gate mana pun, modal + seluruh pot hangus. Tidak ada batas gate, tapi
// peluang tiap gate selalu lebih kecil dari gate sebelumnya (peluang tidak ditampilkan ke pemain).
const numWheel = document.getElementById("numWheel");
const numGateBox = document.getElementById("numGateBox");
const numMessage = document.getElementById("numMessage");
const numPlayBtn = document.getElementById("numPlayBtn");
const numContinueBtn = document.getElementById("numContinueBtn");
const numEnoughBtn = document.getElementById("numEnoughBtn");
const numBetInput = document.getElementById("numBet");
const NUM_MIN_STAKE = 100;

const numState = { active: false, stake: 0, gate: 0, pot: 0 };

// Peluang menembus gate ke-n (n >= 1): 60% di Gate 1, lalu turun 15% (relatif) tiap gate
function numGateChance(n) {
    return Math.max(0.02, 0.60 * Math.pow(0.85, n - 1));
}
// Hadiah menembus gate ke-n: Gate 1 = 50% modal (modal $100 -> $50), naik 25% modal tiap gate
function numGatePrize(n, stake) {
    return Math.round(stake * (0.5 + 0.25 * (n - 1)));
}

function numRefresh() {
    const awaiting = numState.active && !isPlaying;
    const stakeShown = numState.active ? numState.stake : clampBet(numBetInput.value, NUM_MIN_STAKE);
    const nextGate = numState.active ? numState.gate + 1 : 1;
    document.getElementById("numStakeVal").textContent = `$${stakeShown}`;
    document.getElementById("numPotVal").textContent = `$${numState.active ? numState.pot : 0}`;
    document.getElementById("numNextVal").textContent = `+$${numGatePrize(nextGate, stakeShown)}`;
    document.getElementById("numSetup").classList.toggle("hidden", numState.active);
    document.getElementById("numDecision").classList.toggle("hidden", !awaiting);
    if (awaiting) {
        const prize = numGatePrize(numState.gate + 1, numState.stake);
        document.getElementById("numWarn").textContent = isEn()
            ? `Continue: fail Gate ${numState.gate + 1} and you lose EVERYTHING ($${numState.pot}). Pass and win +$${prize} more. Enough: take $${numState.pot} now.`
            : `Lanjut: gagal di Gate ${numState.gate + 1} = SEMUA hangus ($${numState.pot}). Berhasil: +$${prize}. Cukup: ambil $${numState.pot} sekarang.`;
        numEnoughBtn.textContent = isEn() ? `💰 Enough (take $${numState.pot})` : `💰 Cukup (ambil $${numState.pot})`;
    }
}
numBetInput.addEventListener("input", () => { if (!numState.active) numRefresh(); });
numBetInput.addEventListener("change", () => {
    numBetInput.value = clampBet(numBetInput.value, NUM_MIN_STAKE);
    if (!numState.active) numRefresh();
});

// Dipakai saat logout: pemain tidak kehilangan pot karena keluar di tengah permainan
function numAutoCashOut() {
    if (!numState.active) return;
    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += numState.pot;
    numState.active = false;
    numState.stake = 0; numState.gate = 0; numState.pot = 0;
    numPlayBtn.disabled = false;
    numWheel.textContent = "🚪";
    numWheel.className = "num-wheel";
    numGateBox.className = "num-gate-box";
    numGateBox.textContent = "Gate 0";
    numRefresh();
}

function numAttemptGate() {
    const nextGate = numState.gate + 1;
    isPlaying = true;
    numContinueBtn.disabled = true;
    numEnoughBtn.disabled = true;
    numPlayBtn.disabled = true;
    numRefresh(); // sembunyikan panel pilihan selama gerbang diuji
    numWheel.className = "num-wheel";
    numGateBox.className = "num-gate-box";
    numGateBox.textContent = isEn() ? `Crossing Gate ${nextGate}...` : `Menguji Gate ${nextGate}...`;
    setMessage(numMessage, isEn() ? `Trying to pass Gate ${nextGate}...` : `Menguji Gate ${nextGate}...`);

    // Saat berputar: tanda ✔ / ✖ berganti acak tiap tick (tanpa angka)
    const ticker = setInterval(() => {
        if (isGamePaused()) return;
        const good = Math.random() < 0.5;
        numWheel.textContent = good ? "✔" : "✖";
        numWheel.className = "num-wheel " + (good ? "pass" : "fail");
        GameAudio.spinTick();
    }, 85);

    setTimeout(() => {
        clearInterval(ticker);
        const chance = cheatAlwaysWin ? 1 : (cheatUnlucky ? 0 : Math.min(0.95, numGateChance(nextGate) * luckMultiplier));
        const passed = Math.random() < chance;

        if (!passed) {
            numWheel.textContent = "✖";
            numWheel.className = "num-wheel fail";
            numGateBox.className = "num-gate-box fail";
            numGateBox.textContent = isEn() ? `❌ Blocked at Gate ${nextGate}` : `❌ Gagal di Gate ${nextGate}`;
            setMessage(numMessage, nextGate === 1
                ? (isEn() ? `Blocked at Gate 1! Lost -$${numState.stake}` : `Gagal menembus Gate 1! Kalah -$${numState.stake}`)
                : (isEn() ? `Blocked at Gate ${nextGate}! The $${numState.pot} you had built up (stake + winnings) is gone.`
                          : `Gagal di Gate ${nextGate}! $${numState.pot} hangus.`), "lose");
            if (GameAudio.gateFail) GameAudio.gateFail(); else GameAudio.lose();
            numState.active = false;
            numState.stake = 0; numState.gate = 0; numState.pot = 0;
            isPlaying = false;
            numPlayBtn.disabled = false;
            numContinueBtn.disabled = false;
            numEnoughBtn.disabled = false;
            numRefresh();
            updateBalanceUI();
            return;
        }

        numState.gate = nextGate;
        const prize = numGatePrize(nextGate, numState.stake);
        numState.pot += prize;
        numWheel.textContent = "✔";
        numWheel.className = "num-wheel pass";
        numGateBox.className = "num-gate-box pass";
        numGateBox.textContent = isEn() ? `✅ Gate ${nextGate} passed!` : `✅ Gate ${nextGate} ditembus!`;
        setMessage(numMessage, isEn()
            ? `Gate ${nextGate} passed! +$${prize} — pot is now $${numState.pot}.`
            : `Gate ${nextGate} lolos! +$${prize} (total $${numState.pot}).`, "win");
        if (GameAudio.gatePass) GameAudio.gatePass(); else GameAudio.win();
        isPlaying = false;
        numContinueBtn.disabled = false;
        numEnoughBtn.disabled = false;
        numRefresh();
    }, 900);
}

numPlayBtn.addEventListener("click", () => {
    if (!isLoggedIn || isPlaying || isGamePaused() || numState.active) return;
    const stake = clampBet(numBetInput.value, NUM_MIN_STAKE);
    numBetInput.value = stake;
    numWheel.textContent = "🚪";
    numGateBox.textContent = "Gate 0";
    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance -= stake;
    numState.active = true;
    numState.stake = stake;
    numState.gate = 0;
    numState.pot = stake; // pot awal = modal; hadiah tiap gate ditambahkan di atasnya
    updateBalanceUI();
    numAttemptGate();
});

numContinueBtn.addEventListener("click", () => {
    if (!numState.active || isPlaying || isGamePaused()) return;
    numAttemptGate();
});

numEnoughBtn.addEventListener("click", () => {
    if (!numState.active || isPlaying || isGamePaused()) return;
    const payout = numState.pot;
    const profit = payout - numState.stake;
    const gate = numState.gate;
    if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += payout;
    numWheel.className = "num-wheel cashed";
    numGateBox.className = "num-gate-box pass";
    numGateBox.textContent = isEn() ? `💰 Cashed out at Gate ${gate}` : `💰 Berhenti di Gate ${gate}`;
    setMessage(numMessage, isEn()
        ? `Enough! Took $${payout} (profit +$${profit}) after passing Gate ${gate}.`
        : `Cukup! Ambil $${payout} (untung +$${profit}) di Gate ${gate}.`, "win");
    if (GameAudio.cashOut) GameAudio.cashOut(); else GameAudio.win();
    if (gate >= 4 || profit >= 300) unlockBadge("big_win");
    checkLuckEasterEgg(gate >= 3);
    numState.active = false;
    numState.stake = 0; numState.gate = 0; numState.pot = 0;
    numPlayBtn.disabled = false;
    numRefresh();
    updateBalanceUI();
});
numRefresh();

// === INISIALISASI AWAL ===
if (window.I18N) {
    window.I18N.applyDomTranslations();
    dwLang = window.I18N.getLang();
    document.getElementById("langIdBtn").classList.toggle("active", dwLang === "id");
    document.getElementById("langEnBtn").classList.toggle("active", dwLang === "en");
}
renderBadgesUI();
renderMusicPill();
renderPlayTimeUI();
renderSettingsModalState();
refreshAuthButtonsState();
globalDateEl.textContent = formatDateID(currentDate);


// === PATCH NOTES (tombol di samping saldo) ===
function renderPatchNotes() {
    const body = document.getElementById("patchNotesBody");
    if (!body) return;
    if (!PATCH_NOTES.length) {
        body.innerHTML = `<div class="patch-empty">${t("patch_empty")}</div>`;
        return;
    }
    const esc = (x) => String(x).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    body.innerHTML = PATCH_NOTES.map(p => `<div class="patch-entry">
        <h3>${esc(p.version || "")}</h3>
        ${p.date ? `<div class="patch-date">${esc(p.date)}</div>` : ""}
        <ul>${(p.notes || []).map(n => `<li>${esc(n)}</li>`).join("")}</ul>
    </div>`).join("");
}
document.getElementById("openPatchBtn").addEventListener("click", () => {
    renderPatchNotes();
    document.getElementById("patchModal").classList.add("active");
});
document.getElementById("closePatchBtn").addEventListener("click", () => {
    document.getElementById("patchModal").classList.remove("active");
});
document.getElementById("patchModal").addEventListener("click", (e) => {
    if (e.target.id === "patchModal") e.target.classList.remove("active");
});
