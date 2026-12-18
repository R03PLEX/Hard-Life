// =====================================================================
//  BOBBYFISCHER & OPTICHESS — Catur vs Bot
//  Tingkat Kesulitan Biasa:
//    - Easy:    Achilles Theonegan
//    - Medium:  Fico Sosenzo
//    - Hard:    Lorenzo Hanoto
//    - Extreme: Vincent Lee (Stockfish 10 Engine Architecture)
//  Bagian Rahasia (OPTICHESS):
//    - Optimus Leonathan (Stockfish 19 Neural-Style Engine)
// =====================================================================

const ChessEngine = (() => {
    const FILES = "abcdefgh";
    const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
    const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

    // Tapered Piece-Square Tables (dari sudut pandang Putih, baris 0 = rank 8)
    const PST_MG = {
        P: [
            [  0,   0,   0,   0,   0,   0,   0,   0],
            [ 98, 134,  61,  95,  68, 126,  34, -11],
            [ -6,   7,  26,  31,  65,  56,  25, -20],
            [-14,  13,   6,  21,  23,  12,  17, -23],
            [-27,  -2,  -5,  12,  17,   6,  10, -25],
            [-26,  -4,  -4, -10,   3,   3,  33, -12],
            [-35,  -1, -20, -23, -15,  24,  38, -22],
            [  0,   0,   0,   0,   0,   0,   0,   0]
        ],
        N: [
            [-167, -89, -34, -49,  61, -97, -15, -107],
            [ -73, -41,  72,  36,  23,  62,   7,  -17],
            [ -47,  60,  37,  65,  84, 129,  73,   44],
            [  -9,  17,  19,  53,  37,  69,  18,   22],
            [ -13,   4,  16,  13,  28,  19,  21,   -8],
            [ -23,  -9,  12,  10,  19,  17,  25,  -16],
            [ -29, -53, -12,  -3,  -1,  18, -14,  -19],
            [-105, -21, -58, -33, -17, -28, -19,  -23]
        ],
        B: [
            [-29,   4, -82, -37, -25, -42,   7,  -8],
            [-26,  16, -18, -13,  30,  59,  18, -47],
            [-16,  37,  43,  40,  35,  50,  37,  -2],
            [ -4,   5,  19,  50,  37,  37,   7,  -2],
            [ -6,  13,  13,  26,  34,  12,  10,   4],
            [  0,  15,  15,  15,  14,  27,  18,  10],
            [  4,  15,  16,   0,   7,  21,  33,   1],
            [-33,  -3, -14, -21, -13, -12, -39, -21]
        ],
        R: [
            [ 32,  42,  32,  51,  63,   9,  31,  43],
            [ 27,  32,  58,  62,  80,  67,  26,  44],
            [ -5,  19,  26,  36,  17,  45,  61,  16],
            [-24, -11,   7,  26,  24,  35,  -8, -20],
            [-36, -26, -12,  -1,   9,  -7,   6, -23],
            [-45, -25, -16, -17,   3,   0,  -5, -33],
            [-44, -16, -20,  -9,  -1,  11,  -6, -71],
            [-19, -13,   1,  17,  16,   7, -37, -26]
        ],
        Q: [
            [-28,   0,  29,  12,  59,  44,  43,  45],
            [-24, -39,  -5,   1, -16,  57,  28,  54],
            [-13, -17,   7,   8,  29,  56,  47,  57],
            [-27, -27, -16, -16,  -1,  17,  -2,   1],
            [ -9, -26,  -9, -10,  -2,  -4,   3,  -3],
            [-14,   2, -11,  -2,  -5,   2,  14,   5],
            [-35,  -8,  11,   2,   8,  15,  -3,   1],
            [ -1, -18,  -9,  10, -15, -25, -31, -50]
        ],
        K: [
            [-65,  23,  16, -15, -56, -34,   2,  13],
            [ 29,  -1, -20,  -7,  -8,  -4, -38, -29],
            [ -9,  24,   2, -16, -20,   6,  22, -22],
            [-17, -20, -12, -27, -30, -25, -14, -36],
            [-49,  -1, -27, -39, -46, -44, -33, -51],
            [-14, -14, -22, -46, -44, -30, -15, -27],
            [  1,   7,  -8, -64, -43, -16,   9,   8],
            [-15,  36,  12, -54,   8, -28,  24,  14]
        ]
    };

    const PST_EG_K = [
        [-74, -35, -18, -18, -11,  15,   4, -17],
        [-12,  17,  14,  17,  17,  38,  23,  11],
        [ 10,  17,  23,  15,  20,  45,  44,  13],
        [ -8,  22,  24,  27,  26,  33,  26,   3],
        [-18,  -4,  21,  24,  27,  23,   9, -11],
        [-19,  -3,  11,  21,  23,  16,   7,  -9],
        [-27, -11,   4,  13,  14,   4,  -5, -17],
        [-53, -34, -21, -11, -28, -14, -24, -43]
    ];

    // Buku pembukaan untuk Hard, Stockfish 10 (Extreme), dan Stockfish 19 (OPTICHESS)
    const OPENING_BOOK = {
        "": ["e7e5", "c7c5", "e7e6", "d7d5"],
        "e2e4": ["c7c5", "e7e5", "e7e6", "c7c6"],
        "d2d4": ["g8f6", "d7d5"],
        "c2c4": ["e7e5", "g8f6", "c7c5"],
        "g1f3": ["d7d5", "g8f6", "c7c5"],
        "e2e4 c7c5": ["d7d6", "b8c6", "e7e6"],
        "e2e4 c7c5 g1f3": ["d7d6", "b8c6", "e7e6"],
        "e2e4 e7e5": ["b8c6", "g8f6"],
        "e2e4 e7e5 g1f3": ["b8c6", "g8f6"],
        "e2e4 e7e5 g1f3 b8c6 f1b5": ["a7a6", "g8f6"],
        "e2e4 e7e5 g1f3 b8c6 f1c4": ["f8c5", "g8f6"],
        "d2d4 d7d5": ["e7e6", "c7c6"],
        "d2d4 d7d5 c2c4": ["e7e6", "c7c6"],
        "d2d4 g8f6": ["g7g6", "e7e6", "d7d5"],
        "d2d4 g8f6 c2c4": ["g7g6", "e7e6"]
    };

    const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const sq = (r, c) => FILES[c] + (8 - r);
    const opp = (color) => (color === "w" ? "b" : "w");
    const uci = (m) => sq(m.fr, m.fc) + sq(m.tr, m.tc) + (m.promo ? m.promo.toLowerCase() : "");

    function initialBoard() {
        const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
        const b = Array.from({ length: 8 }, () => Array(8).fill(null));
        for (let c = 0; c < 8; c++) {
            b[0][c] = "b" + back[c];
            b[1][c] = "bP";
            b[6][c] = "wP";
            b[7][c] = "w" + back[c];
        }
        return b;
    }

    function newState() {
        return {
            board: initialBoard(),
            turn: "w",
            castle: { wK: true, wQ: true, bK: true, bQ: true },
            ep: null,
            half: 0,
            cap: { w: [], b: [] }
        };
    }

    function findKing(board, color) {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) if (board[r][c] === color + "K") return { r, c };
        }
        return null;
    }

    function isAttacked(board, r, c, by) {
        const pr = by === "w" ? r + 1 : r - 1;
        for (const dc of [-1, 1]) {
            if (inB(pr, c + dc) && board[pr][c + dc] === by + "P") return true;
        }
        for (const [dr, dc] of KNIGHT) {
            const rr = r + dr, cc = c + dc;
            if (inB(rr, cc) && board[rr][cc] === by + "N") return true;
        }
        for (const [dr, dc] of KING) {
            const rr = r + dr, cc = c + dc;
            if (inB(rr, cc) && board[rr][cc] === by + "K") return true;
        }
        for (const [dr, dc] of ROOK) {
            let rr = r + dr, cc = c + dc;
            while (inB(rr, cc)) {
                const p = board[rr][cc];
                if (p) { if (p[0] === by && (p[1] === "R" || p[1] === "Q")) return true; break; }
                rr += dr; cc += dc;
            }
        }
        for (const [dr, dc] of BISHOP) {
            let rr = r + dr, cc = c + dc;
            while (inB(rr, cc)) {
                const p = board[rr][cc];
                if (p) { if (p[0] === by && (p[1] === "B" || p[1] === "Q")) return true; break; }
                rr += dr; cc += dc;
            }
        }
        return false;
    }

    function inCheck(board, color) {
        const k = findKing(board, color);
        return !!k && isAttacked(board, k.r, k.c, opp(color));
    }

    function genPseudo(st, color, capturesOnly = false) {
        const moves = [];
        const b = st.board;
        const enemy = opp(color);

        const push = (fr, fc, tr, tc, extra = {}) => {
            moves.push({ fr, fc, tr, tc, piece: b[fr][fc], captured: b[tr][tc], promo: null, ep: false, castle: null, double: false, ...extra });
        };

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = b[r][c];
                if (!p || p[0] !== color) continue;
                const t = p[1];

                if (t === "P") {
                    const dir = color === "w" ? -1 : 1;
                    const startRow = color === "w" ? 6 : 1;
                    const promoRow = color === "w" ? 0 : 7;
                    const r1 = r + dir;
                    const addPawn = (tr, tc, extra = {}) => {
                        if (tr === promoRow) {
                            ["Q", "R", "B", "N"].forEach(pr => push(r, c, tr, tc, { ...extra, promo: pr }));
                        } else {
                            push(r, c, tr, tc, extra);
                        }
                    };
                    if (!capturesOnly && inB(r1, c) && !b[r1][c]) {
                        addPawn(r1, c);
                        if (r === startRow && !b[r + 2 * dir][c]) push(r, c, r + 2 * dir, c, { double: true });
                    }
                    for (const dc of [-1, 1]) {
                        const cc = c + dc;
                        if (!inB(r1, cc)) continue;
                        const target = b[r1][cc];
                        if (target && target[0] === enemy) {
                            addPawn(r1, cc);
                        } else if (!target && st.ep && st.ep.r === r1 && st.ep.c === cc) {
                            push(r, c, r1, cc, { ep: true, captured: b[r][cc] });
                        }
                    }
                } else if (t === "N" || t === "K") {
                    for (const [dr, dc] of (t === "N" ? KNIGHT : KING)) {
                        const rr = r + dr, cc = c + dc;
                        if (!inB(rr, cc)) continue;
                        const target = b[rr][cc];
                        if (target && target[0] === color) continue;
                        if (capturesOnly && !target) continue;
                        push(r, c, rr, cc);
                    }
                } else {
                    const dirs = t === "R" ? ROOK : t === "B" ? BISHOP : ROOK.concat(BISHOP);
                    for (const [dr, dc] of dirs) {
                        let rr = r + dr, cc = c + dc;
                        while (inB(rr, cc)) {
                            const target = b[rr][cc];
                            if (target) {
                                if (target[0] === enemy) push(r, c, rr, cc);
                                break;
                            }
                            if (!capturesOnly) push(r, c, rr, cc);
                            rr += dr; cc += dc;
                        }
                    }
                }
            }
        }
        return moves;
    }

    function genCastles(st, color) {
        const out = [];
        const b = st.board;
        const row = color === "w" ? 7 : 0;
        const enemy = opp(color);
        if (b[row][4] !== color + "K") return out;
        if (isAttacked(b, row, 4, enemy)) return out;

        if (st.castle[color + "K"] && b[row][7] === color + "R" && !b[row][5] && !b[row][6]
            && !isAttacked(b, row, 5, enemy) && !isAttacked(b, row, 6, enemy)) {
            out.push({ fr: row, fc: 4, tr: row, tc: 6, piece: color + "K", captured: null, promo: null, ep: false, castle: "K", double: false });
        }
        if (st.castle[color + "Q"] && b[row][0] === color + "R" && !b[row][1] && !b[row][2] && !b[row][3]
            && !isAttacked(b, row, 3, enemy) && !isAttacked(b, row, 2, enemy)) {
            out.push({ fr: row, fc: 4, tr: row, tc: 2, piece: color + "K", captured: null, promo: null, ep: false, castle: "Q", double: false });
        }
        return out;
    }

    function boardAfter(board, m) {
        const nb = board.map(row => row.slice());
        const color = m.piece[0];
        nb[m.tr][m.tc] = m.promo ? color + m.promo : m.piece;
        nb[m.fr][m.fc] = null;
        if (m.ep) nb[m.fr][m.tc] = null;
        if (m.castle === "K") { nb[m.tr][5] = nb[m.tr][7]; nb[m.tr][7] = null; }
        if (m.castle === "Q") { nb[m.tr][3] = nb[m.tr][0]; nb[m.tr][0] = null; }
        return nb;
    }

    function legalMoves(st, color = st.turn) {
        const out = [];
        for (const m of genPseudo(st, color)) {
            if (!inCheck(boardAfter(st.board, m), color)) out.push(m);
        }
        return out.concat(genCastles(st, color));
    }

    function applyMove(st, m) {
        const color = m.piece[0];
        const board = boardAfter(st.board, m);
        const castle = { ...st.castle };

        if (m.piece[1] === "K") { castle[color + "K"] = false; castle[color + "Q"] = false; }
        const touch = (r, c) => {
            if (r === 7 && c === 0) castle.wQ = false;
            if (r === 7 && c === 7) castle.wK = false;
            if (r === 0 && c === 0) castle.bQ = false;
            if (r === 0 && c === 7) castle.bK = false;
        };
        touch(m.fr, m.fc);
        touch(m.tr, m.tc);

        const cap = { w: st.cap.w, b: st.cap.b };
        if (m.captured) {
            const owner = m.captured[0];
            cap[owner] = cap[owner].concat(m.captured[1]);
        }

        return {
            board,
            turn: opp(st.turn),
            castle,
            ep: m.double ? { r: (m.fr + m.tr) / 2, c: m.fc } : null,
            half: (m.piece[1] === "P" || m.captured) ? 0 : st.half + 1,
            cap
        };
    }

    function insufficientMaterial(board) {
        const minors = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (!p || p[1] === "K") continue;
                if (p[1] === "P" || p[1] === "R" || p[1] === "Q") return false;
                minors.push({ t: p[1], shade: (r + c) % 2 });
            }
        }
        if (minors.length <= 1) return true;
        return minors.every(m => m.t === "B") && minors.every(m => m.shade === minors[0].shade);
    }

    function positionKey(st) {
        const rows = st.board.map(row => row.map(p => p || ".").join(",")).join("/");
        const rights = ["wK", "wQ", "bK", "bQ"].map(k => (st.castle[k] ? 1 : 0)).join("");
        return `${rows} ${st.turn} ${rights} ${st.ep ? st.ep.c : "-"}`;
    }

    function analyze(st, keys = []) {
        const moves = legalMoves(st, st.turn);
        const check = inCheck(st.board, st.turn);
        let over = null;
        if (moves.length === 0) {
            over = check ? { type: "checkmate", winner: opp(st.turn) } : { type: "stalemate", winner: null };
        } else if (insufficientMaterial(st.board)) {
            over = { type: "insufficient", winner: null };
        } else if (st.half >= 100) {
            over = { type: "fifty", winner: null };
        } else {
            const key = positionKey(st);
            if (keys.filter(k => k === key).length >= 3) over = { type: "repetition", winner: null };
        }
        return { moves, check, over };
    }

    function toSAN(move, legal, after) {
        let base;
        if (move.castle) {
            base = move.castle === "K" ? "O-O" : "O-O-O";
        } else {
            const t = move.piece[1];
            const dest = sq(move.tr, move.tc);
            if (t === "P") {
                base = (move.captured ? FILES[move.fc] + "x" : "") + dest + (move.promo ? "=" + move.promo : "");
            } else {
                let dis = "";
                const others = legal.filter(o => !(o.fr === move.fr && o.fc === move.fc) && !o.castle && o.piece === move.piece && o.tr === move.tr && o.tc === move.tc);
                if (others.length) {
                    const sameFile = others.some(o => o.fc === move.fc);
                    const sameRank = others.some(o => o.fr === move.fr);
                    if (!sameFile) dis = FILES[move.fc];
                    else if (!sameRank) dis = String(8 - move.fr);
                    else dis = FILES[move.fc] + (8 - move.fr);
                }
                base = t + dis + (move.captured ? "x" : "") + dest;
            }
        }
        if (after.over && after.over.type === "checkmate") return base + "#";
        if (after.check) return base + "+";
        return base;
    }

    // ---- Evaluasi Posisi Lanjut (untuk Hard, Stockfish 10 Extreme, Stockfish 19) ----
    function evaluateSimple(board) {
        let s = 0;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (!p) continue;
                const color = p[0], t = p[1];
                const centre = 3 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)) + 0.5;
                let v = VAL[t];
                if (t === "P") v += (color === "w" ? 6 - r : r - 1) * 6 + centre * 3;
                else if (t === "N") v += centre * 9;
                else if (t === "B") v += centre * 5;
                else if (t === "Q") v += centre * 2;
                else if (t === "K" && (r === 0 || r === 7) && (c === 1 || c === 2 || c === 6)) v += 25;
                s += color === "w" ? v : -v;
            }
        }
        return s;
    }

    function evaluateAdvanced(board, deepEval = false) {
        let score = 0;
        let nonPawnMat = 0;
        let wBishops = 0, bBishops = 0;
        const wPawnsOnFile = [0, 0, 0, 0, 0, 0, 0, 0];
        const bPawnsOnFile = [0, 0, 0, 0, 0, 0, 0, 0];
        const wPawnMinR = [8, 8, 8, 8, 8, 8, 8, 8];
        const bPawnMaxR = [-1, -1, -1, -1, -1, -1, -1, -1];

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (!p || p[1] === "K") continue;
                if (p[1] !== "P") nonPawnMat += VAL[p[1]];
            }
        }
        const egWeight = Math.max(0, Math.min(1, 1 - nonPawnMat / 4800));

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (!p) continue;
                const color = p[0], t = p[1];
                const pr = color === "w" ? r : 7 - r;
                let v = VAL[t];
                if (t === "K") {
                    v += PST_MG.K[pr][c] * (1 - egWeight) + PST_EG_K[pr][c] * egWeight;
                } else {
                    v += PST_MG[t][pr][c];
                }
                if (t === "B") {
                    if (color === "w") wBishops++; else bBishops++;
                } else if (t === "P") {
                    if (color === "w") {
                        wPawnsOnFile[c]++;
                        if (r < wPawnMinR[c]) wPawnMinR[c] = r;
                    } else {
                        bPawnsOnFile[c]++;
                        if (r > bPawnMaxR[c]) bPawnMaxR[c] = r;
                    }
                }
                score += color === "w" ? v : -v;
            }
        }

        // Sepasang Gajah
        if (wBishops >= 2) score += 38;
        if (bBishops >= 2) score -= 38;

        if (deepEval) {
            // Struktur pion: doubled, isolated, passed pawns, rook open file
            for (let c = 0; c < 8; c++) {
                if (wPawnsOnFile[c] > 1) score -= (wPawnsOnFile[c] - 1) * 18;
                if (bPawnsOnFile[c] > 1) score += (bPawnsOnFile[c] - 1) * 18;

                const wIso = wPawnsOnFile[c] > 0 && (c === 0 || wPawnsOnFile[c - 1] === 0) && (c === 7 || wPawnsOnFile[c + 1] === 0);
                const bIso = bPawnsOnFile[c] > 0 && (c === 0 || bPawnsOnFile[c - 1] === 0) && (c === 7 || bPawnsOnFile[c + 1] === 0);
                if (wIso) score -= 16;
                if (bIso) score += 16;

                if (wPawnsOnFile[c] > 0) {
                    const r = wPawnMinR[c];
                    const blocked = (bPawnsOnFile[c] > 0 && bPawnMaxR[c] < r)
                        || (c > 0 && bPawnsOnFile[c - 1] > 0 && bPawnMaxR[c - 1] < r)
                        || (c < 7 && bPawnsOnFile[c + 1] > 0 && bPawnMaxR[c + 1] < r);
                    if (!blocked) score += 20 + (6 - r) * 12;
                }
                if (bPawnsOnFile[c] > 0) {
                    const r = bPawnMaxR[c];
                    const blocked = (wPawnsOnFile[c] > 0 && wPawnMinR[c] > r)
                        || (c > 0 && wPawnsOnFile[c - 1] > 0 && wPawnMinR[c - 1] > r)
                        || (c < 7 && wPawnsOnFile[c + 1] > 0 && wPawnMinR[c + 1] > r);
                    if (!blocked) score -= 20 + (r - 1) * 12;
                }
            }

            // Benteng di lajur terbuka / semi-terbuka
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const p = board[r][c];
                    if (!p || p[1] !== "R") continue;
                    if (p[0] === "w") {
                        if (wPawnsOnFile[c] === 0) score += bPawnsOnFile[c] === 0 ? 24 : 12;
                    } else {
                        if (bPawnsOnFile[c] === 0) score -= wPawnsOnFile[c] === 0 ? 24 : 12;
                    }
                }
            }
        }
        return score;
    }

    const MATE = 100000;

    // ---- Mesin Pencarian Alpha-Beta + TT + Iterative Deepening (Stockfish 10 / 19 style) ----
    const tt = new Map();
    const killers = Array.from({ length: 16 }, () => [null, null]);

    function sameMove(a, b) {
        return a && b && a.fr === b.fr && a.fc === b.fc && a.tr === b.tr && a.tc === b.tc && a.promo === b.promo;
    }

    function orderMoves(moves, ttMove = null, ply = 0) {
        const k1 = killers[ply] ? killers[ply][0] : null;
        const k2 = killers[ply] ? killers[ply][1] : null;
        return moves.sort((a, b) => {
            if (sameMove(a, ttMove)) return -1e9;
            if (sameMove(b, ttMove)) return 1e9;
            const sa = (a.captured ? VAL[a.captured[1]] * 10 - VAL[a.piece[1]] + 5000 : 0)
                + (a.promo ? 8000 : 0)
                + (sameMove(a, k1) ? 3000 : sameMove(a, k2) ? 2000 : 0)
                + (a.castle ? 350 : 0);
            const sb = (b.captured ? VAL[b.captured[1]] * 10 - VAL[b.piece[1]] + 5000 : 0)
                + (b.promo ? 8000 : 0)
                + (sameMove(b, k1) ? 3000 : sameMove(b, k2) ? 2000 : 0)
                + (b.castle ? 350 : 0);
            return sb - sa;
        });
    }

    function bestMove(st, level, keys = [], uciHistory = []) {
        const moves = legalMoves(st, st.turn);
        if (moves.length === 0) return null;

        // 1. Easy ("Achilles Theonegan"): bermain santai, kadang langkah acak
        if (level === "easy") {
            if (Math.random() < 0.45) {
                const pick = moves[Math.floor(Math.random() * moves.length)];
                return { move: pick, depth: 1, nodes: moves.length, scoreCp: 0 };
            }
            let best = moves[0], bestS = -Infinity, nodes = 0;
            for (const m of moves) {
                nodes++;
                const ns = applyMove(st, m);
                const after = analyze(ns, keys.concat(positionKey(ns)));
                let sc = after.over && after.over.type === "checkmate"
                    ? MATE
                    : (after.over ? 0 : -(ns.turn === "w" ? 1 : -1) * evaluateSimple(ns.board));
                sc += Math.random() * 65 - 32;
                if (sc > bestS) { bestS = sc; best = m; }
            }
            return { move: best, depth: 1, nodes, scoreCp: Math.round(bestS) };
        }

        // 2. Buku pembukaan untuk Hard, Extreme (SF10), dan Stockfish 19 (OPTICHESS)
        if (level === "hard" || level === "extreme" || level === "stockfish19") {
            const histKey = uciHistory.join(" ");
            const bookOpts = OPENING_BOOK[histKey];
            if (bookOpts && bookOpts.length) {
                const candidate = bookOpts[Math.floor(Math.random() * bookOpts.length)];
                const match = moves.find(m => uci(m) === candidate);
                if (match) return { move: match, depth: "Book", nodes: 1, scoreCp: 15 };
            }
        }

        // Konfigurasi per level
        const cfg = {
            normal:      { maxDepth: 3, timeBudgetMs: 280,  deepEval: false, noise: 12, qDepth: 4, lmr: false },
            hard:        { maxDepth: 4, timeBudgetMs: 520,  deepEval: true,  noise: 3,  qDepth: 5, lmr: true },
            extreme:     { maxDepth: 6, timeBudgetMs: 900,  deepEval: true,  noise: 0,  qDepth: 6, lmr: true },
            stockfish19: { maxDepth: 7, timeBudgetMs: 1450, deepEval: true,  noise: 0,  qDepth: 7, lmr: true }
        }[level] || { maxDepth: 3, timeBudgetMs: 300, deepEval: false, noise: 8, qDepth: 4, lmr: false };

        if (tt.size > 40000) tt.clear();
        const INF = MATE * 10;
        const startTime = performance.now();
        let timeUp = false;
        let nodes = 0;

        const evalPos = (s) => {
            const sign = s.turn === "w" ? 1 : -1;
            return sign * (cfg.deepEval ? evaluateAdvanced(s.board, level === "extreme" || level === "stockfish19") : evaluateSimple(s.board));
        };

        function quiesce(s, alpha, beta, qd) {
            nodes++;
            if ((nodes & 1023) === 0 && performance.now() - startTime > cfg.timeBudgetMs) {
                timeUp = true;
                return alpha;
            }
            const stand = evalPos(s);
            if (qd <= 0 || stand >= beta) return stand;
            if (stand > alpha) alpha = stand;

            const caps = orderMoves(genPseudo(s, s.turn, true));
            for (const m of caps) {
                if (m.captured && m.captured[1] === "K") return MATE;
                const sc = -quiesce(applyMove(s, m), -beta, -alpha, qd - 1);
                if (timeUp) return alpha;
                if (sc >= beta) return sc;
                if (sc > alpha) alpha = sc;
            }
            return alpha;
        }

        function negamax(s, depth, ply, alpha, beta, allowNull = true) {
            nodes++;
            if ((nodes & 1023) === 0 && performance.now() - startTime > cfg.timeBudgetMs) {
                timeUp = true;
                return 0;
            }

            const key = `${level}:${positionKey(s)}`;
            const ttEntry = tt.get(key);
            if (ttEntry && ttEntry.depth >= depth) {
                if (ttEntry.flag === 0) return ttEntry.score;
                if (ttEntry.flag === -1 && ttEntry.score > alpha) alpha = ttEntry.score;
                else if (ttEntry.flag === 1 && ttEntry.score < beta) beta = ttEntry.score;
                if (alpha >= beta) return ttEntry.score;
            }

            const inChk = inCheck(s.board, s.turn);
            if (inChk && depth < 1 && ply < 10) depth = 1; // Check extension

            if (depth <= 0) return quiesce(s, alpha, beta, cfg.qDepth);

            // Null-move pruning aman (hanya bila beta berada di rentang wajar non-mate)
            if (allowNull && !inChk && depth >= 3 && Math.abs(beta) < MATE - 200 && (level === "extreme" || level === "stockfish19")) {
                const nullSt = { ...s, turn: opp(s.turn), ep: null };
                const nullScore = -negamax(nullSt, depth - 3, ply + 1, -beta, -beta + 1, false);
                if (timeUp) return 0;
                if (nullScore >= beta) return beta;
            }

            const castles = (s.castle[s.turn + "K"] || s.castle[s.turn + "Q"]) ? genCastles(s, s.turn) : [];
            const pseudo = genPseudo(s, s.turn).concat(castles);
            orderMoves(pseudo, ttEntry ? ttEntry.move : null, Math.min(ply, 15));

            let legalCount = 0;
            let bestVal = -INF;
            let bestM = null;
            const origAlpha = alpha;

            for (let i = 0; i < pseudo.length; i++) {
                const m = pseudo[i];
                if (m.captured && m.captured[1] === "K") return MATE - ply;
                const ns = applyMove(s, m);
                if (inCheck(ns.board, s.turn)) continue;
                legalCount++;

                let sc;
                if (cfg.lmr && legalCount > 4 && depth >= 3 && !m.captured && !m.promo && !inChk) {
                    sc = -negamax(ns, depth - 2, ply + 1, -alpha - 1, -alpha, true);
                    if (!timeUp && sc > alpha) {
                        sc = -negamax(ns, depth - 1, ply + 1, -beta, -alpha, true);
                    }
                } else {
                    sc = -negamax(ns, depth - 1, ply + 1, -beta, -alpha, true);
                }

                if (timeUp) return 0;
                if (sc > bestVal) {
                    bestVal = sc;
                    bestM = m;
                }
                if (bestVal > alpha) alpha = bestVal;
                if (alpha >= beta) {
                    if (!m.captured && ply < 16) {
                        killers[ply][1] = killers[ply][0];
                        killers[ply][0] = m;
                    }
                    break;
                }
            }

            if (legalCount === 0) {
                return inChk ? -(MATE - ply) : 0;
            }

            if (!timeUp) {
                const flag = bestVal <= origAlpha ? 1 : bestVal >= beta ? -1 : 0;
                tt.set(key, { depth, score: bestVal, flag, move: bestM });
            }
            return bestVal;
        }

        // Iterative Deepening di Root
        let globalBest = moves[0];
        let globalScore = 0;
        let reachedDepth = 1;

        for (let d = 1; d <= cfg.maxDepth; d++) {
            let iterBest = null;
            let iterBestScore = -INF;
            const orderedRoot = orderMoves(moves.slice(), globalBest, 0);

            for (const m of orderedRoot) {
                const ns = applyMove(st, m);
                const after = analyze(ns, keys.concat(positionKey(ns)));
                let sc;
                if (after.over && after.over.type === "checkmate") {
                    sc = MATE;
                } else if (after.over) {
                    sc = 0;
                } else {
                    sc = -negamax(ns, d - 1, 1, -INF, INF, true);
                }
                if (timeUp) break;
                if (cfg.noise > 0) sc += (Math.random() * cfg.noise * 2) - cfg.noise;
                if (sc > iterBestScore) {
                    iterBestScore = sc;
                    iterBest = m;
                }
            }

            if (timeUp) break;
            if (iterBest) {
                globalBest = iterBest;
                globalScore = iterBestScore;
                reachedDepth = d;
                if (globalScore >= MATE - 20) break;
            }
            if (performance.now() - startTime > cfg.timeBudgetMs * 0.72) break;
        }

        // Skor dari sudut pandang Hitam positif = Hitam unggul; untuk display Putih positif = Putih unggul
        const whitePerspectiveCp = st.turn === "b" ? -Math.round(globalScore) : Math.round(globalScore);
        return { move: globalBest, depth: reachedDepth, nodes, scoreCp: whitePerspectiveCp };
    }

    return {
        FILES, VAL, sq, opp, uci,
        newState, legalMoves, applyMove, analyze, toSAN, bestMove, positionKey, findKing
    };
})();

// ---------------------------------------------------------------------
//  PROFIL BOT CATUR BIASA & RAHASIA
// ---------------------------------------------------------------------
const CHESS_BOTS = {
    easy:   { name: "Achilles Theonegan", avatar: "🛡️", tagId: "Easy", tagEn: "Easy" },
    normal: { name: "Fico Sosenzo",       avatar: "🎩", tagId: "Medium", tagEn: "Medium" },
    hard:   { name: "Lorenzo Hanoto",     avatar: "🦊", tagId: "Hard", tagEn: "Hard" },
    extreme:{ name: "Vincent Lee",        avatar: "🦅", tagId: "Extreme • Stockfish 10", tagEn: "Extreme • Stockfish 10" }
};

// ---------------------------------------------------------------------
//  FACTORY UI CATUR (dipakai oleh Catur Biasa & OPTICHESS Rahasia)
// ---------------------------------------------------------------------
function createChessController(cfg) {
    const E = ChessEngine;
    const GLYPH = { K: "\u265A", Q: "\u265B", R: "\u265C", B: "\u265D", N: "\u265E", P: "\u265F" };
    const NAME_ID = { K: "Raja", Q: "Ratu", R: "Benteng", B: "Gajah", N: "Kuda", P: "Pion" };
    const NAME_EN = { K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight", P: "Pawn" };
    const TEXT = "\uFE0E";

    let st = null;
    let keys = [];
    let sans = [];
    let ucis = [];
    let undoStack = [];
    let selected = null;
    let status = null;
    let lastMove = null;
    let level = cfg.defaultLevel;
    let busy = false;
    let promoMoves = null;
    let initialized = false;
    let telemetry = { depth: "-", nodes: 0, scoreCp: 0 };

    const $ = (id) => document.getElementById(id);
    const tr = (k, vars) => (window.I18N ? window.I18N.t(k, vars) : k);
    const pieceName = (t) => (window.I18N && window.I18N.isEn() ? NAME_EN[t] : NAME_ID[t]);

    function getBotInfo() {
        if (cfg.isSecret) {
            return { name: "Optimus Leonathan", avatar: "⚡" };
        }
        const b = CHESS_BOTS[level] || CHESS_BOTS.normal;
        return { name: b.name, avatar: b.avatar };
    }

    function reset() {
        st = E.newState();
        keys = [E.positionKey(st)];
        sans = [];
        ucis = [];
        undoStack = [];
        selected = null;
        lastMove = null;
        busy = false;
        promoMoves = null;
        telemetry = { depth: "-", nodes: 0, scoreCp: 0 };
        status = E.analyze(st, keys);
        render();
    }

    function pieceHtml(p) {
        return `<span class="piece ${p[0] === "w" ? "white" : "black"}">${GLYPH[p[1]]}${TEXT}</span>`;
    }

    function renderBotHeader() {
        const bot = getBotInfo();
        const nameEl = $(cfg.botNameId);
        const avatarEl = $(cfg.botAvatarId);
        if (nameEl) nameEl.textContent = bot.name;
        if (avatarEl) avatarEl.textContent = bot.avatar;

        if (cfg.isSecret) {
            const evalEl = $("optiEvalText");
            const depthEl = $("optiDepthText");
            const nodesEl = $("optiNodesText");
            const barEl = $("optiEvalBarFill");
            if (evalEl && depthEl && nodesEl && barEl) {
                const cp = telemetry.scoreCp;
                const pawns = (cp / 100).toFixed(2);
                const sign = cp > 0 ? "+" : "";
                evalEl.textContent = Math.abs(cp) > 50000 ? (cp > 0 ? "+M" : "-M") : `${sign}${pawns}`;
                depthEl.textContent = String(telemetry.depth);
                nodesEl.textContent = telemetry.nodes.toLocaleString("en-US");
                const whitePct = Math.max(4, Math.min(96, 50 + (cp / 800) * 45));
                barEl.style.width = `${whitePct}%`;
            }
        }
    }

    function render() {
        const boardEl = $(cfg.boardId);
        const kingSq = status && status.check ? E.findKing(st.board, st.turn) : null;
        const targets = new Map();
        if (selected && !status.over) {
            status.moves.filter(m => m.fr === selected.r && m.fc === selected.c)
                .forEach(m => targets.set(`${m.tr},${m.tc}`, m));
        }

        let html = "";
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = st.board[r][c];
                const cls = ["chess-cell", (r + c) % 2 === 0 ? "light" : "dark"];
                if (selected && selected.r === r && selected.c === c) cls.push("selected");
                if (lastMove && ((lastMove.fr === r && lastMove.fc === c) || (lastMove.tr === r && lastMove.tc === c))) cls.push("last-move");
                if (kingSq && kingSq.r === r && kingSq.c === c) cls.push("in-check");
                const tm = targets.get(`${r},${c}`);
                if (tm) cls.push(tm.captured ? "target-capture" : "target-move");
                if (p && p[0] === "w" && st.turn === "w" && !status.over && !busy) cls.push("can-pick");

                const label = `${E.sq(r, c)}${p ? " " + pieceName(p[1]) : ""}`;
                html += `<div class="${cls.join(" ")}" data-r="${r}" data-c="${c}" role="button" aria-label="${label}">`;
                if (c === 0) html += `<span class="coord coord-rank">${8 - r}</span>`;
                if (r === 7) html += `<span class="coord coord-file">${E.FILES[c]}</span>`;
                if (p) html += pieceHtml(p);
                html += `</div>`;
            }
        }
        boardEl.innerHTML = html;

        renderBotHeader();
        renderCaptured();
        renderMoves();
        renderStatus();
        renderOverlays();
        $(cfg.undoId).disabled = busy || undoStack.length === 0;
    }

    function renderCaptured() {
        const order = { Q: 0, R: 1, B: 2, N: 3, P: 4 };
        const sum = (list) => list.reduce((a, t) => a + E.VAL[t], 0);
        const sortList = (list) => list.slice().sort((a, b) => order[a] - order[b]);
        const whiteTook = st.cap.b;
        const blackTook = st.cap.w;
        const diff = sum(whiteTook) - sum(blackTook);

        $(cfg.botCapId).innerHTML =
            sortList(whiteTook).map(t => `<span class="cap-piece black">${GLYPH[t]}${TEXT}</span>`).join("") +
            (diff > 0 ? `<span class="cap-diff">+${Math.round(diff / 100)}</span>` : "");
        $(cfg.playerCapId).innerHTML =
            sortList(blackTook).map(t => `<span class="cap-piece white">${GLYPH[t]}${TEXT}</span>`).join("") +
            (diff < 0 ? `<span class="cap-diff">+${Math.round(-diff / 100)}</span>` : "");
    }

    function renderMoves() {
        const el = $(cfg.movesId);
        if (sans.length === 0) {
            el.innerHTML = `<span class="moves-empty">${tr("chess_moves_empty")}</span>`;
            return;
        }
        let html = "";
        for (let i = 0; i < sans.length; i += 2) {
            html += `<span class="mv-pair"><span class="mv-num">${i / 2 + 1}.</span><span class="mv">${sans[i]}</span>${sans[i + 1] ? `<span class="mv">${sans[i + 1]}</span>` : ""}</span>`;
        }
        el.innerHTML = html;
        el.scrollLeft = el.scrollWidth;
    }

    function resultText() {
        const o = status.over;
        if (!o) return "";
        const botName = getBotInfo().name;
        if (o.type === "checkmate") return o.winner === "w" ? tr("chess_win", { bot: botName }) : tr("chess_lose", { bot: botName });
        if (o.type === "stalemate") return tr("chess_stalemate");
        if (o.type === "insufficient") return tr("chess_insuff");
        if (o.type === "fifty") return tr("chess_fifty");
        return tr("chess_rep");
    }

    function renderStatus() {
        const info = $(cfg.turnInfoId);
        const pill = $(cfg.statusPillId);
        const botName = getBotInfo().name;
        pill.className = "chess-status";
        if (status.over) {
            info.textContent = resultText();
            pill.classList.add(status.over.winner === "w" ? "win" : status.over.winner === "b" ? "lose" : "draw");
        } else if (st.turn === "w") {
            if (status.check) {
                info.textContent = tr("chess_in_check");
                pill.classList.add("check");
            } else {
                info.textContent = selected ? tr("chess_pick_dest") : tr("chess_your_turn");
                pill.classList.add("turn-white");
            }
        } else {
            info.textContent = status.check ? tr("chess_bot_check", { bot: botName }) : tr("chess_bot_think", { bot: botName });
            pill.classList.add(status.check ? "check" : "turn-black");
        }
    }

    function renderOverlays() {
        const promo = $(cfg.promoId);
        if (promoMoves) {
            promo.classList.remove("hidden");
            $(cfg.promoChoicesId).innerHTML = ["Q", "R", "B", "N"].map(t =>
                `<button type="button" class="promo-btn" data-promo="${t}">
                    <span class="piece white">${GLYPH[t]}${TEXT}</span><small>${pieceName(t)}</small>
                </button>`).join("");
        } else {
            promo.classList.add("hidden");
        }

        const res = $(cfg.resultId);
        if (status.over) {
            res.classList.remove("hidden");
            res.dataset.kind = status.over.winner === "w" ? "win" : status.over.winner === "b" ? "lose" : "draw";
            $(cfg.resultTitleId).textContent = status.over.type === "checkmate" ? tr("chess_title_checkmate") : tr("chess_title_draw");
            $(cfg.resultTextId).textContent = resultText();
        } else {
            res.classList.add("hidden");
        }
    }

    function commit(move) {
        const legal = status.moves;
        const next = E.applyMove(st, move);
        keys.push(E.positionKey(next));
        ucis.push(E.uci(move));
        const after = E.analyze(next, keys);
        sans.push(E.toSAN(move, legal, after));

        if (after.over && after.over.type === "checkmate") GameAudio.chessCheck();
        else if (after.check) GameAudio.chessCheck();
        else if (move.captured) GameAudio.chessCapture();
        else GameAudio.chessMove();

        st = next;
        status = after;
        lastMove = move;
        selected = null;
        promoMoves = null;

        if (after.over && after.over.type === "checkmate" && after.over.winner === "w") {
            if (typeof window.onChessWin === "function") window.onChessWin(cfg.isSecret ? "stockfish19" : level);
        }
    }

    function playerMove(move) {
        undoStack.push({ st, keys: keys.slice(), sans: sans.slice(), ucis: ucis.slice(), lastMove });
        commit(move);
        busy = !status.over && st.turn === "b";
        render();
        if (busy) setTimeout(botTurn, cfg.isSecret ? 240 : 320);
    }

    function botTurn() {
        if (!busy || !st || st.turn !== "b") return;
        const result = E.bestMove(st, cfg.isSecret ? "stockfish19" : level, keys, ucis);
        if (!result || !result.move) { busy = false; render(); return; }
        telemetry = { depth: result.depth, nodes: result.nodes, scoreCp: result.scoreCp };
        commit(result.move);
        busy = false;
        render();
    }

    function onBoardClick(e) {
        const cell = e.target.closest(".chess-cell");
        if (!cell || busy || promoMoves || status.over || st.turn !== "w") return;
        const r = +cell.dataset.r, c = +cell.dataset.c;
        const p = st.board[r][c];

        if (selected) {
            const cands = status.moves.filter(m => m.fr === selected.r && m.fc === selected.c && m.tr === r && m.tc === c);
            if (cands.length) {
                if (cands.length > 1) { promoMoves = cands; render(); }
                else playerMove(cands[0]);
                return;
            }
        }
        if (p && p[0] === "w" && !(selected && selected.r === r && selected.c === c)) selected = { r, c };
        else selected = null;
        render();
    }

    function onPromoClick(e) {
        const btn = e.target.closest(".promo-btn");
        if (btn && promoMoves) {
            const move = promoMoves.find(m => m.promo === btn.dataset.promo);
            if (move) playerMove(move);
            return;
        }
        if (e.target.id === cfg.promoId) { promoMoves = null; selected = null; render(); }
    }

    function undo() {
        if (busy || undoStack.length === 0) return;
        const snap = undoStack.pop();
        st = snap.st; keys = snap.keys; sans = snap.sans; ucis = snap.ucis; lastMove = snap.lastMove;
        selected = null; promoMoves = null;
        status = E.analyze(st, keys);
        render();
    }

    function setLevel(next) {
        if (cfg.isSecret) return;
        level = next;
        ["easy", "normal", "hard", "extreme"].forEach(lv => {
            const el = $(cfg.levelBtns[lv]);
            if (el) el.classList.toggle("active", next === lv);
        });
        if (st) render();
    }

    function init() {
        if (initialized) return;
        initialized = true;
        $(cfg.boardId).addEventListener("click", onBoardClick);
        $(cfg.promoId).addEventListener("click", onPromoClick);
        $(cfg.resetId).addEventListener("click", reset);
        $(cfg.againId).addEventListener("click", reset);
        $(cfg.undoId).addEventListener("click", undo);
        if (!cfg.isSecret && cfg.levelBtns) {
            Object.entries(cfg.levelBtns).forEach(([lv, id]) => {
                const btn = $(id);
                if (btn) btn.addEventListener("click", () => setLevel(lv));
            });
        }
        $(cfg.closeId).addEventListener("click", close);
        $(cfg.modalId).addEventListener("click", (e) => { if (e.target.id === cfg.modalId) close(); });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && $(cfg.modalId).classList.contains("active")) close();
        });
        if (window.I18N) {
            window.I18N.onChange(() => { if (st) render(); });
        }
    }

    function open() {
        init();
        if (!st || (status && status.over)) reset(); else render();
        $(cfg.modalId).classList.add("active");
        if (typeof window.onGamePauseChanged === "function") window.onGamePauseChanged();
        if (typeof window.refreshAudioMood === "function") window.refreshAudioMood();
    }

    function close() {
        $(cfg.modalId).classList.remove("active");
        if (typeof window.onGamePauseChanged === "function") window.onGamePauseChanged();
        if (typeof window.refreshAudioMood === "function") window.refreshAudioMood();
    }

    return { open, close, reset, setLevel };
}

const ChessUI = createChessController({
    isSecret: false,
    defaultLevel: "normal",
    modalId: "chessModal",
    boardId: "chessBoard",
    promoId: "chessPromoOverlay",
    promoChoicesId: "chessPromoChoices",
    resultId: "chessResultOverlay",
    resultTitleId: "chessResultTitle",
    resultTextId: "chessResultText",
    againId: "chessResultAgainBtn",
    resetId: "resetChessBtn",
    undoId: "chessUndoBtn",
    closeId: "closeChessBtn",
    movesId: "chessMoveList",
    turnInfoId: "chessTurnInfo",
    statusPillId: "chessStatusPill",
    botNameId: "chessBotName",
    botAvatarId: "chessBotAvatar",
    botCapId: "chessBotCaptured",
    playerCapId: "chessPlayerCaptured",
    levelBtns: {
        easy: "chessLevelEasy",
        normal: "chessLevelNormal",
        hard: "chessLevelHard",
        extreme: "chessLevelExtreme"
    }
});

const OptiChessUI = createChessController({
    isSecret: true,
    defaultLevel: "stockfish19",
    modalId: "optiChessModal",
    boardId: "optiChessBoard",
    promoId: "optiChessPromoOverlay",
    promoChoicesId: "optiChessPromoChoices",
    resultId: "optiChessResultOverlay",
    resultTitleId: "optiChessResultTitle",
    resultTextId: "optiChessResultText",
    againId: "optiChessResultAgainBtn",
    resetId: "optiResetChessBtn",
    undoId: "optiChessUndoBtn",
    closeId: "closeOptiChessBtn",
    movesId: "optiChessMoveList",
    turnInfoId: "optiChessTurnInfo",
    statusPillId: "optiChessStatusPill",
    botNameId: "optiChessBotName",
    botAvatarId: "optiChessBotAvatar",
    botCapId: "optiChessBotCaptured",
    playerCapId: "optiChessPlayerCaptured"
});

function openExtraMinigameChess() {
    ChessUI.open();
}

function openOptiChess() {
    OptiChessUI.open();
}

const chessLevelOptiBtn = document.getElementById("chessLevelOpti");
if (chessLevelOptiBtn) {
    chessLevelOptiBtn.addEventListener("click", () => {
        ChessUI.close();
        OptiChessUI.open();
    });
}
const optiBackToBotsBtn = document.getElementById("optiBackToBotsBtn");
if (optiBackToBotsBtn) {
    optiBackToBotsBtn.addEventListener("click", () => {
        OptiChessUI.close();
        ChessUI.open();
    });
}
