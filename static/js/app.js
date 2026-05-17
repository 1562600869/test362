const App = {
    user: null,
    currentGame: null,
    gameEngine: null,
    roomId: null,
    playerIndex: 0,
    isSpectator: false,
    lastMoveTime: 0,
    pollXhr: null,
    replayMode: false,
    replayMoves: [],
    replayIndex: 0,
    replayBoard: null,
    selectedChecker: null,
    validCheckerMoves: [],
    lastMove: null,

    games: { gomoku: Gomoku, othello: Othello, checkers: Checkers },

    init() {
        this.bindEvents();
        this.showScreen('login-screen');
    },

    bindEvents() {
        document.getElementById('login-btn').addEventListener('click', () => this.login());
        document.getElementById('username-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.login();
        });

        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
        });

        document.getElementById('create-room-btn').addEventListener('click', () => this.createRoom());
        document.getElementById('refresh-rooms').addEventListener('click', () => this.loadRooms());

        document.getElementById('back-btn').addEventListener('click', () => this.leaveGame());
        document.getElementById('restart-btn').addEventListener('click', () => this.restartGame());
        document.getElementById('replay-btn').addEventListener('click', () => this.startReplay());
        document.getElementById('prev-move').addEventListener('click', () => this.replayPrev());
        document.getElementById('next-move').addEventListener('click', () => this.replayNext());

        document.getElementById('game-canvas').addEventListener('click', (e) => this.onCanvasClick(e));
        document.getElementById('modal-confirm').addEventListener('click', () => this.closeModal());
        document.getElementById('modal-cancel').addEventListener('click', () => this.closeModal());
    },

    showScreen(id) {
        document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
        document.getElementById(id).classList.remove('hidden');
    },

    switchTab(tab) {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
        document.getElementById(`${tab}-tab`).classList.add('active');

        if (tab === 'lobby') this.loadRooms();
        if (tab === 'history') this.loadHistory();
        if (tab === 'leaderboard') this.loadLeaderboard();
    },

    async login() {
        const username = document.getElementById('username-input').value.trim();
        if (!username) return;

        try {
            const res = await fetch('/api/user', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username })
            });
            const data = await res.json();
            if (data.error) {
                this.showModal('错误', data.error);
                return;
            }
            this.user = data;
            this.updateUserInfo();
            this.showScreen('main-screen');
            this.loadRooms();
        } catch (e) {
            this.showModal('错误', '连接服务器失败');
        }
    },

    updateUserInfo() {
        document.getElementById('user-rank').textContent = this.user.icon;
        document.getElementById('user-name').textContent = this.user.username;
        document.getElementById('user-elo').textContent = `ELO ${this.user.elo}`;
    },

    async createRoom() {
        const gameType = document.getElementById('game-type-select').value;
        const mode = document.getElementById('mode-select').value;

        if (mode === 'local') {
            this.startLocalGame(gameType);
            return;
        }

        try {
            const res = await fetch('/api/room/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: this.user.id, game_type: gameType, mode })
            });
            const data = await res.json();
            if (data.error) {
                this.showModal('错误', data.error);
                return;
            }
            this.roomId = data.room_id;
            this.playerIndex = 0;
            this.isSpectator = false;
            this.joinGame(gameType, mode);
        } catch (e) {
            this.showModal('错误', '创建房间失败');
        }
    },

    startLocalGame(gameType) {
        this.roomId = null;
        this.playerIndex = -1;
        this.isSpectator = false;
        this.joinGame(gameType, 'local');
    },

    async joinRoom(roomId) {
        try {
            const res = await fetch('/api/room/join', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ room_id: roomId, user_id: this.user.id })
            });
            const data = await res.json();
            if (data.error) {
                this.showModal('错误', data.error);
                return;
            }
            this.roomId = roomId;
            this.playerIndex = data.player_index;
            this.isSpectator = false;

            const roomRes = await fetch(`/api/room?id=${roomId}`);
            const room = await roomRes.json();
            this.joinGame(room.game_type, room.mode);
        } catch (e) {
            this.showModal('错误', '加入房间失败');
        }
    },

    async watchRoom(roomId) {
        try {
            const res = await fetch('/api/watch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ room_id: roomId, user_id: this.user.id })
            });
            const data = await res.json();
            if (data.error) {
                this.showModal('错误', data.error);
                return;
            }
            this.roomId = roomId;
            this.isSpectator = true;

            const roomRes = await fetch(`/api/room?id=${roomId}`);
            const room = await roomRes.json();
            this.joinGame(room.game_type, room.mode, room);
        } catch (e) {
            this.showModal('错误', '进入观战失败');
        }
    },

    joinGame(gameType, mode, roomData = null) {
        this.currentGame = gameType;
        this.gameEngine = this.games[gameType];
        this.showScreen('game-screen');

        document.getElementById('game-title').textContent = this.gameEngine.name;
        document.getElementById('replay-btn').classList.add('hidden');
        document.getElementById('restart-btn').classList.add('hidden');
        document.getElementById('replay-controls').classList.add('hidden');

        const canvas = document.getElementById('game-canvas');
        const size = gameType === 'gomoku' ? 600 : 520;
        canvas.width = size;
        canvas.height = size;

        if (roomData && roomData.board) {
            this.gameState = {
                board: roomData.board,
                currentPlayer: roomData.current_player,
                status: roomData.status,
                winner: roomData.winner,
                mode: mode
            };
            this.updatePlayers(roomData.players);
        } else {
            this.gameState = {
                board: this.gameEngine.createBoard(),
                currentPlayer: 0,
                status: mode === 'local' ? 'playing' : 'waiting',
                winner: null,
                mode: mode
            };
            if (mode === 'local') {
                this.updatePlayers([this.user.username, '玩家2']);
            } else if (mode === 'ai') {
                this.updatePlayers([this.user.username, 'AI']);
            } else if (roomData) {
                this.updatePlayers(roomData.players);
            } else {
                this.updatePlayers([this.user.username, '等待中...']);
            }
        }

        this.selectedChecker = null;
        this.validCheckerMoves = [];
        this.lastMove = null;
        this.renderBoard();
        this.updateStatus();

        if (this.roomId) {
            this.startPolling();
        }

        if (mode === 'ai' && this.gameState.currentPlayer === 1) {
            setTimeout(() => this.aiMove(), 500);
        }
    },

    updatePlayers(players) {
        for (let i = 0; i < 2; i++) {
            const card = document.getElementById(`player-${i}`);
            card.querySelector('.player-name').textContent = players[i];
            card.querySelector('.player-piece').textContent = this.gameEngine.pieceSymbols[i];
        }
    },

    updateStatus() {
        for (let i = 0; i < 2; i++) {
            const card = document.getElementById(`player-${i}`);
            card.classList.toggle('active', this.gameState.currentPlayer === i && this.gameState.status === 'playing');
        }

        const indicator = document.getElementById('turn-indicator');
        if (this.gameState.status === 'waiting') {
            indicator.textContent = '等待对手加入...';
            indicator.style.background = '#ffc107';
        } else if (this.gameState.status === 'finished') {
            if (this.gameState.winner === 'draw') {
                indicator.textContent = '平局！';
                indicator.style.background = '#6c757d';
            } else {
                const winner = this.gameState.winner === 0 ? '黑方' : '白方';
                indicator.textContent = `${winner}获胜！`;
                indicator.style.background = '#28a745';
            }
            document.getElementById('replay-btn').classList.remove('hidden');
            if (this.gameState.mode === 'local' || this.gameState.mode === 'ai') {
                document.getElementById('restart-btn').classList.remove('hidden');
            }
        } else {
            const player = this.gameState.currentPlayer === 0 ? '黑方' : '白方';
            indicator.textContent = `当前回合：${player}`;
            indicator.style.background = '#667eea';

            if (!this.isSpectator && this.gameState.mode === 'online' && this.playerIndex !== this.gameState.currentPlayer) {
                indicator.textContent += ' (等待对手)';
            }
        }
    },

    renderBoard() {
        const canvas = document.getElementById('game-canvas');
        const ctx = canvas.getContext('2d');

        if (this.currentGame === 'checkers') {
            this.gameEngine.draw(ctx, canvas, this.gameState.board, this.lastMove, this.selectedChecker, this.validCheckerMoves);
        } else {
            this.gameEngine.draw(ctx, canvas, this.gameState.board, this.lastMove);
        }
    },

    onCanvasClick(e) {
        if (this.gameState.status !== 'playing') return;
        if (this.replayMode) return;
        if (this.isSpectator) return;

        if (this.gameState.mode === 'online' && this.playerIndex !== this.gameState.currentPlayer) return;
        if (this.gameState.mode === 'ai' && this.gameState.currentPlayer === 1) return;

        const canvas = document.getElementById('game-canvas');
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;

        if (this.currentGame === 'checkers') {
            this.handleCheckersClick(x, y);
        } else {
            this.handleNormalClick(x, y);
        }
    },

    handleNormalClick(x, y) {
        const { row, col } = this.gameEngine.getMoveFromClick(document.getElementById('game-canvas'), x, y);

        if (this.currentGame === 'othello') {
            const validMoves = this.gameEngine.getValidMoves(this.gameState.board, this.gameState.currentPlayer);
            if (!validMoves.some(m => m[0] === row && m[1] === col)) return;
        } else {
            if (!this.gameEngine.isValidMove(this.gameState.board, row, col, this.gameState.currentPlayer)) return;
        }

        this.makeMove(row, col);
    },

    handleCheckersClick(x, y) {
        const { row, col } = this.gameEngine.getMoveFromClick(document.getElementById('game-canvas'), x, y);
        const piece = this.gameState.board[row][col];
        const currentPiece = this.gameState.currentPlayer + 1;
        const currentKing = currentPiece + 2;

        if (this.selectedChecker) {
            const move = this.validCheckerMoves.find(m => m.to[0] === row && m.to[1] === col);
            if (move) {
                this.makeCheckerMove(move);
                return;
            }
        }

        if (piece === currentPiece || piece === currentKing) {
            const allMoves = this.gameEngine.getMoves(this.gameState.board, this.gameState.currentPlayer);
            const hasJumps = allMoves.some(m => m.jumps.length > 0);

            if (hasJumps) {
                const pieceMoves = allMoves.filter(m =>
                    m.from[0] === row && m.from[1] === col && m.jumps.length > 0
                );
                if (pieceMoves.length > 0) {
                    this.selectedChecker = [row, col];
                    this.validCheckerMoves = pieceMoves;
                    this.renderBoard();
                    return;
                }
            } else {
                const pieceMoves = allMoves.filter(m => m.from[0] === row && m.from[1] === col);
                if (pieceMoves.length > 0) {
                    this.selectedChecker = [row, col];
                    this.validCheckerMoves = pieceMoves;
                    this.renderBoard();
                    return;
                }
            }
        }

        this.selectedChecker = null;
        this.validCheckerMoves = [];
        this.renderBoard();
    },

    makeMove(row, col) {
        const player = this.gameState.currentPlayer;
        this.gameEngine.makeMove(this.gameState.board, row, col, player);
        this.lastMove = [row, col];

        const winner = this.gameEngine.checkWin(this.gameState.board, row, col, player);
        if (winner !== null) {
            this.gameState.winner = winner;
            this.gameState.status = 'finished';
        } else {
            if (this.currentGame === 'othello') {
                const nextPlayer = 1 - player;
                const nextMoves = this.gameEngine.getValidMoves(this.gameState.board, nextPlayer);
                if (nextMoves.length > 0) {
                    this.gameState.currentPlayer = nextPlayer;
                } else {
                    const currMoves = this.gameEngine.getValidMoves(this.gameState.board, player);
                    if (currMoves.length === 0) {
                        this.gameState.winner = this.gameEngine.checkWin(this.gameState.board, row, col, player);
                        this.gameState.status = 'finished';
                    }
                }
            } else {
                this.gameState.currentPlayer = 1 - player;
            }
        }

        this.renderBoard();
        this.updateStatus();
        this.sendMove({ row, col });

        if (this.gameState.status === 'playing' && this.gameState.mode === 'ai' && this.gameState.currentPlayer === 1) {
            setTimeout(() => this.aiMove(), 500);
        }
    },

    makeCheckerMove(move) {
        const player = this.gameState.currentPlayer;
        this.gameEngine.makeMove(this.gameState.board, move, player);
        this.lastMove = move;
        this.selectedChecker = null;
        this.validCheckerMoves = [];

        const winner = this.gameEngine.checkWin(this.gameState.board, move.to[0], move.to[1], player);
        if (winner !== null) {
            this.gameState.winner = winner;
            this.gameState.status = 'finished';
        } else {
            this.gameState.currentPlayer = 1 - player;
        }

        this.renderBoard();
        this.updateStatus();
        this.sendMove({ checkerMove: move });

        if (this.gameState.status === 'playing' && this.gameState.mode === 'ai' && this.gameState.currentPlayer === 1) {
            setTimeout(() => this.aiMove(), 500);
        }
    },

    aiMove() {
        const aiMove = GameAI.getMove(this.currentGame, this.gameState.board, 1);
        if (!aiMove) {
            this.gameState.currentPlayer = 0;
            this.renderBoard();
            this.updateStatus();
            return;
        }

        if (this.currentGame === 'checkers' && aiMove.move) {
            this.gameEngine.makeMove(this.gameState.board, aiMove.move, 1);
            this.lastMove = aiMove.move;
            const winner = this.gameEngine.checkWin(this.gameState.board, aiMove.move.to[0], aiMove.move.to[1], 1);
            if (winner !== null) {
                this.gameState.winner = winner;
                this.gameState.status = 'finished';
            } else {
                this.gameState.currentPlayer = 0;
            }
            this.renderBoard();
            this.updateStatus();
            this.sendMove({ checkerMove: aiMove.move });
        } else if (aiMove.row !== undefined) {
            this.gameEngine.makeMove(this.gameState.board, aiMove.row, aiMove.col, 1);
            this.lastMove = [aiMove.row, aiMove.col];
            const winner = this.gameEngine.checkWin(this.gameState.board, aiMove.row, aiMove.col, 1);
            if (winner !== null) {
                this.gameState.winner = winner;
                this.gameState.status = 'finished';
            } else {
                if (this.currentGame === 'othello') {
                    const nextMoves = this.gameEngine.getValidMoves(this.gameState.board, 0);
                    if (nextMoves.length === 0) {
                        const aiMoves = this.gameEngine.getValidMoves(this.gameState.board, 1);
                        if (aiMoves.length === 0) {
                            this.gameState.winner = this.gameEngine.checkWin(this.gameState.board, aiMove.row, aiMove.col, 1);
                            this.gameState.status = 'finished';
                        }
                    } else {
                        this.gameState.currentPlayer = 0;
                    }
                } else {
                    this.gameState.currentPlayer = 0;
                }
            }
            this.renderBoard();
            this.updateStatus();
            this.sendMove({ row: aiMove.row, col: aiMove.col });
        }
    },

    async sendMove(moveData) {
        if (!this.roomId || this.gameState.mode !== 'online') return;

        try {
            await fetch('/api/move', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    room_id: this.roomId,
                    user_id: this.user.id,
                    move: moveData,
                    board: this.gameState.board,
                    winner: this.gameState.winner
                })
            });
        } catch (e) {
            console.error('Send move failed', e);
        }
    },

    startPolling() {
        if (this.pollXhr) {
            try { this.pollXhr.abort(); } catch (e) {}
        }
        this.poll();
    },

    async poll() {
        if (!this.roomId || document.getElementById('game-screen').classList.contains('hidden')) return;

        try {
            const res = await fetch(`/api/poll?room_id=${this.roomId}&last_move=${this.lastMoveTime}`);
            const data = await res.json();

            if (data.status === 'closed') {
                this.showModal('提示', '房间已关闭');
                this.leaveGame();
                return;
            }

            if (data.timeout) {
                setTimeout(() => this.poll(), 100);
                return;
            }

            if (data.last_move_at !== undefined && data.last_move_at > this.lastMoveTime) {
                if (data.board) {
                    this.gameState.board = data.board;
                }
                if (data.current_player !== undefined) {
                    this.gameState.currentPlayer = data.current_player;
                }
                if (data.moves && data.moves.length > 0) {
                    const lastMove = data.moves[data.moves.length - 1];
                    if (lastMove.move) {
                        if (lastMove.move.checkerMove) {
                            this.lastMove = lastMove.move.checkerMove;
                        } else {
                            this.lastMove = [lastMove.move.row, lastMove.move.col];
                        }
                    }
                }
                this.lastMoveTime = data.last_move_at;
                this.renderBoard();
            }

            if (data.status !== undefined && data.status !== this.gameState.status) {
                this.gameState.status = data.status;
                if (data.winner !== undefined) this.gameState.winner = data.winner;
                this.updateStatus();
            }

            if (this.gameState.status === 'playing' && this.gameState.mode === 'ai' && this.gameState.currentPlayer === 1) {
                setTimeout(() => this.aiMove(), 500);
            }

            if (data.spectator_count !== undefined) {
                document.getElementById('spectators').textContent = `👀 ${data.spectator_count}`;
            }

            setTimeout(() => this.poll(), 100);
        } catch (e) {
            setTimeout(() => this.poll(), 1000);
        }
    },

    applyRemoteMove(moveData) {
        const move = moveData.move;
        const player = moveData.player;

        if (move.checkerMove) {
            this.gameEngine.makeMove(this.gameState.board, move.checkerMove, player);
            this.lastMove = move.checkerMove;
        } else {
            this.gameEngine.makeMove(this.gameState.board, move.row, move.col, player);
            this.lastMove = [move.row, move.col];
        }

        this.gameState.currentPlayer = 1 - player;
        this.renderBoard();
        this.updateStatus();
    },

    leaveGame() {
        if (this.roomId) {
            fetch('/api/room/leave', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ room_id: this.roomId, user_id: this.user.id })
            });
            if (this.pollXhr) {
                try { this.pollXhr.abort(); } catch (e) {}
            }
        }
        this.roomId = null;
        this.showScreen('main-screen');
        this.loadRooms();
    },

    restartGame() {
        this.gameState = {
            board: this.gameEngine.createBoard(),
            currentPlayer: 0,
            status: 'playing',
            winner: null,
            mode: this.gameState.mode
        };
        this.lastMove = null;
        this.selectedChecker = null;
        this.validCheckerMoves = [];
        this.replayMode = false;
        document.getElementById('replay-btn').classList.add('hidden');
        document.getElementById('restart-btn').classList.add('hidden');
        document.getElementById('replay-controls').classList.add('hidden');
        this.updateStatus();
        this.renderBoard();

        if (this.gameState.mode === 'ai' && this.gameState.currentPlayer === 1) {
            setTimeout(() => this.aiMove(), 500);
        }
    },

    startReplay() {
        this.replayMode = true;
        this.replayBoard = this.gameEngine.createBoard();
        this.replayMoves = [];
        this.replayIndex = 0;

        const tempState = { board: this.gameEngine.createBoard(), currentPlayer: 0 };
        if (this.roomId) {
            fetch(`/api/room?id=${this.roomId}`)
                .then(r => r.json())
                .then(data => {
                    this.replayMoves = data.moves || [];
                    this.showReplayControls();
                });
        } else {
            this.showModal('提示', '本地对局暂不支持重放');
        }
    },

    showReplayControls() {
        document.getElementById('replay-controls').classList.remove('hidden');
        this.replayBoard = this.gameEngine.createBoard();
        this.replayIndex = 0;
        this.updateReplayDisplay();
    },

    updateReplayDisplay() {
        document.getElementById('move-count').textContent = `${this.replayIndex}/${this.replayMoves.length}`;
        document.getElementById('prev-move').disabled = this.replayIndex <= 0;
        document.getElementById('next-move').disabled = this.replayIndex >= this.replayMoves.length;

        this.replayBoard = this.gameEngine.createBoard();
        for (let i = 0; i < this.replayIndex; i++) {
            const m = this.replayMoves[i];
            if (m.move.checkerMove) {
                this.gameEngine.makeMove(this.replayBoard, m.move.checkerMove, m.player);
            } else {
                this.gameEngine.makeMove(this.replayBoard, m.move.row, m.move.col, m.player);
            }
        }

        const canvas = document.getElementById('game-canvas');
        const ctx = canvas.getContext('2d');
        if (this.currentGame === 'checkers') {
            this.gameEngine.draw(ctx, canvas, this.replayBoard, null, null, []);
        } else {
            this.gameEngine.draw(ctx, canvas, this.replayBoard, null);
        }
    },

    replayPrev() {
        if (this.replayIndex > 0) {
            this.replayIndex--;
            this.updateReplayDisplay();
        }
    },

    replayNext() {
        if (this.replayIndex < this.replayMoves.length) {
            this.replayIndex++;
            this.updateReplayDisplay();
        }
    },

    async loadRooms() {
        try {
            const res = await fetch('/api/rooms');
            const data = await res.json();
            const container = document.getElementById('rooms-list');

            if (data.rooms.length === 0) {
                container.innerHTML = '<p class="empty-tip">暂无房间，创建一个吧！</p>';
                return;
            }

            const gameNames = { gomoku: '五子棋', othello: '黑白棋', checkers: '跳棋' };
            container.innerHTML = data.rooms.map(room => `
                <div class="room-card">
                    <div class="room-info">
                        <div class="room-game-type">${gameNames[room.game_type] || room.game_type}</div>
                        <div class="room-players">${room.players.join(' vs ')}</div>
                    </div>
                    <span class="room-status ${room.status}">${room.status === 'waiting' ? '等待加入' : '游戏中'}</span>
                    ${room.status === 'waiting' ? `<button class="join-btn" data-room="${room.id}">加入</button>` : ''}
                    ${room.status === 'playing' ? `<button class="watch-btn" data-room="${room.id}">观战</button>` : ''}
                </div>
            `).join('');

            container.querySelectorAll('.join-btn').forEach(btn => {
                btn.addEventListener('click', () => this.joinRoom(btn.dataset.room));
            });
            container.querySelectorAll('.watch-btn').forEach(btn => {
                btn.addEventListener('click', () => this.watchRoom(btn.dataset.room));
            });
        } catch (e) {
            console.error('Load rooms failed', e);
        }
    },

    async loadHistory() {
        try {
            const res = await fetch(`/api/games?user_id=${this.user.id}`);
            const data = await res.json();
            const container = document.getElementById('games-list');

            if (data.games.length === 0) {
                container.innerHTML = '<p class="empty-tip">暂无对局记录</p>';
                return;
            }

            const gameNames = { gomoku: '五子棋', othello: '黑白棋', checkers: '跳棋' };
            container.innerHTML = data.games.map(game => {
                let result = '平局';
                if (game.winner !== 'draw' && game.winner !== null && game.winner !== undefined) {
                    const winnerName = game.players[game.winner];
                    result = winnerName === this.user.username ? '胜利' : '失败';
                }
                return `
                    <div class="game-card">
                        <div class="room-info">
                            <div class="room-game-type">${gameNames[game.game_type] || game.game_type}</div>
                            <div class="room-players">${game.players.join(' vs ')}</div>
                        </div>
                        <span class="room-status ${result === '胜利' ? 'waiting' : 'playing'}">${result}</span>
                        <button class="replay-btn" data-game="${game.id}">查看</button>
                    </div>
                `;
            }).join('');

            container.querySelectorAll('.replay-btn').forEach(btn => {
                btn.addEventListener('click', () => this.watchReplay(btn.dataset.game));
            });
        } catch (e) {
            console.error('Load history failed', e);
        }
    },

    async watchReplay(gameId) {
        try {
            const res = await fetch(`/api/game?id=${gameId}`);
            const data = await res.json();
            if (data.error) {
                this.showModal('错误', data.error);
                return;
            }

            this.currentGame = data.game_type;
            this.gameEngine = this.games[data.game_type];
            this.showScreen('game-screen');
            document.getElementById('game-title').textContent = this.gameEngine.name + ' (重放)';

            const canvas = document.getElementById('game-canvas');
            const size = data.game_type === 'gomoku' ? 600 : 520;
            canvas.width = size;
            canvas.height = size;

            this.updatePlayers(data.players.map(p => p.name));
            document.getElementById('replay-btn').classList.add('hidden');
            document.getElementById('restart-btn').classList.add('hidden');

            this.replayMoves = data.moves || [];
            this.replayMode = true;
            this.showReplayControls();
        } catch (e) {
            this.showModal('错误', '加载对局失败');
        }
    },

    async loadLeaderboard() {
        try {
            const res = await fetch('/api/leaderboard');
            const data = await res.json();
            const container = document.getElementById('leaderboard-list');

            if (data.players.length === 0) {
                container.innerHTML = '<p class="empty-tip">暂无数据</p>';
                return;
            }

            container.innerHTML = data.players.map((p, i) => `
                <div class="leaderboard-item ${i < 3 ? 'top-' + (i + 1) : ''}">
                    <div class="rank-number">${i + 1}</div>
                    <div class="rank-icon">${p.icon}</div>
                    <div class="player-name-col">${p.username}</div>
                    <div class="player-stats">${p.wins}胜 ${p.losses}负 ${p.win_rate}%</div>
                    <div class="player-elo-col">${p.elo}</div>
                </div>
            `).join('');
        } catch (e) {
            console.error('Load leaderboard failed', e);
        }
    },

    showModal(title, message, showCancel = false) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;
        document.getElementById('modal-cancel').classList.toggle('hidden', !showCancel);
        document.getElementById('modal').classList.remove('hidden');
    },

    closeModal() {
        document.getElementById('modal').classList.add('hidden');
    }
};

window.addEventListener('DOMContentLoaded', () => App.init());
