const Othello = {
    name: '黑白棋',
    size: 8,
    pieceSymbols: ['⚫', '⚪'],
    directions: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],

    createBoard() {
        const board = [];
        for (let i = 0; i < this.size; i++) {
            board.push(new Array(this.size).fill(0));
        }
        board[3][3] = 2;
        board[3][4] = 1;
        board[4][3] = 1;
        board[4][4] = 2;
        return board;
    },

    getFlips(board, row, col, player) {
        const piece = player + 1;
        const opponent = 2 - player;
        const flips = [];

        for (const [dr, dc] of this.directions) {
            const dirFlips = [];
            let r = row + dr, c = col + dc;
            while (r >= 0 && r < this.size && c >= 0 && c < this.size && board[r][c] === opponent) {
                dirFlips.push([r, c]);
                r += dr;
                c += dc;
            }
            if (r >= 0 && r < this.size && c >= 0 && c < this.size && board[r][c] === piece && dirFlips.length > 0) {
                flips.push(...dirFlips);
            }
        }
        return flips;
    },

    isValidMove(board, row, col, player) {
        if (row < 0 || row >= this.size || col < 0 || col >= this.size) return false;
        if (board[row][col] !== 0) return false;
        return this.getFlips(board, row, col, player).length > 0;
    },

    getValidMoves(board, player) {
        const moves = [];
        for (let i = 0; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if (this.isValidMove(board, i, j, player)) {
                    moves.push([i, j]);
                }
            }
        }
        return moves;
    },

    makeMove(board, row, col, player) {
        const flips = this.getFlips(board, row, col, player);
        if (flips.length === 0) return false;
        board[row][col] = player + 1;
        for (const [r, c] of flips) {
            board[r][c] = player + 1;
        }
        return true;
    },

    checkWin(board, lastRow, lastCol, player) {
        const moves0 = this.getValidMoves(board, 0);
        const moves1 = this.getValidMoves(board, 1);
        if (moves0.length > 0 || moves1.length > 0) return null;

        let count1 = 0, count2 = 0;
        for (let i = 0; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if (board[i][j] === 1) count1++;
                else if (board[i][j] === 2) count2++;
            }
        }
        if (count1 > count2) return 0;
        if (count2 > count1) return 1;
        return 'draw';
    },

    isBoardFull(board) {
        for (let i = 0; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if (board[i][j] === 0) return false;
            }
        }
        return true;
    },

    draw(ctx, canvas, board, lastMove, currentPlayerOverride) {
        const size = this.size;
        const padding = 20;
        const cellSize = (canvas.width - padding * 2) / size;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#2E8B57';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = '#1a5c38';
        ctx.lineWidth = 2;
        for (let i = 0; i <= size; i++) {
            ctx.beginPath();
            ctx.moveTo(padding + i * cellSize, padding);
            ctx.lineTo(padding + i * cellSize, canvas.height - padding);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(padding, padding + i * cellSize);
            ctx.lineTo(canvas.width - padding, padding + i * cellSize);
            ctx.stroke();
        }

        let displayPlayer = currentPlayerOverride;
        if (displayPlayer === undefined && window.gameState) {
            displayPlayer = window.gameState.currentPlayer;
        }
        const validMoves = displayPlayer !== undefined ? this.getValidMoves(board, displayPlayer) : [];

        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                const x = padding + j * cellSize + cellSize / 2;
                const y = padding + i * cellSize + cellSize / 2;
                const radius = cellSize * 0.4;

                if (board[i][j] !== 0) {
                    if (board[i][j] === 1) {
                        const gradient = ctx.createRadialGradient(x - 3, y - 3, 0, x, y, radius);
                        gradient.addColorStop(0, '#666');
                        gradient.addColorStop(1, '#000');
                        ctx.fillStyle = gradient;
                    } else {
                        const gradient = ctx.createRadialGradient(x - 3, y - 3, 0, x, y, radius);
                        gradient.addColorStop(0, '#fff');
                        gradient.addColorStop(1, '#ccc');
                        ctx.fillStyle = gradient;
                    }
                    ctx.beginPath();
                    ctx.arc(x, y, radius, 0, Math.PI * 2);
                    ctx.fill();

                    if (lastMove && lastMove[0] === i && lastMove[1] === j) {
                        ctx.strokeStyle = '#ff0000';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                } else if (validMoves.some(m => m[0] === i && m[1] === j)) {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
                    ctx.beginPath();
                    ctx.arc(x, y, radius * 0.3, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    },

    getMoveFromClick(canvas, x, y) {
        const padding = 20;
        const cellSize = (canvas.width - padding * 2) / this.size;
        const col = Math.floor((x - padding) / cellSize);
        const row = Math.floor((y - padding) / cellSize);
        return { row, col };
    }
};
