const Gomoku = {
    name: '五子棋',
    size: 15,
    pieceSymbols: ['⚫', '⚪'],

    createBoard() {
        const board = [];
        for (let i = 0; i < this.size; i++) {
            board.push(new Array(this.size).fill(0));
        }
        return board;
    },

    isValidMove(board, row, col, player) {
        return row >= 0 && row < this.size && col >= 0 && col < this.size && board[row][col] === 0;
    },

    makeMove(board, row, col, player) {
        if (!this.isValidMove(board, row, col, player)) return false;
        board[row][col] = player + 1;
        return true;
    },

    undoMove(board, row, col) {
        board[row][col] = 0;
    },

    checkWin(board, row, col, player) {
        const piece = player + 1;
        const directions = [
            [[0, 1], [0, -1]],
            [[1, 0], [-1, 0]],
            [[1, 1], [-1, -1]],
            [[1, -1], [-1, 1]]
        ];

        for (const [d1, d2] of directions) {
            let count = 1;
            let r = row + d1[0], c = col + d1[1];
            while (r >= 0 && r < this.size && c >= 0 && c < this.size && board[r][c] === piece) {
                count++;
                r += d1[0];
                c += d1[1];
            }
            r = row + d2[0];
            c = col + d2[1];
            while (r >= 0 && r < this.size && c >= 0 && c < this.size && board[r][c] === piece) {
                count++;
                r += d2[0];
                c += d2[1];
            }
            if (count >= 5) return true;
        }
        return false;
    },

    isBoardFull(board) {
        for (let i = 0; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if (board[i][j] === 0) return false;
            }
        }
        return true;
    },

    draw(ctx, canvas, board, lastMove) {
        const size = this.size;
        const padding = 30;
        const cellSize = (canvas.width - padding * 2) / (size - 1);

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#DEB887';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = '#8B4513';
        ctx.lineWidth = 1;
        for (let i = 0; i < size; i++) {
            ctx.beginPath();
            ctx.moveTo(padding + i * cellSize, padding);
            ctx.lineTo(padding + i * cellSize, canvas.height - padding);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(padding, padding + i * cellSize);
            ctx.lineTo(canvas.width - padding, padding + i * cellSize);
            ctx.stroke();
        }

        const starPoints = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];
        ctx.fillStyle = '#8B4513';
        for (const [r, c] of starPoints) {
            ctx.beginPath();
            ctx.arc(padding + c * cellSize, padding + r * cellSize, 4, 0, Math.PI * 2);
            ctx.fill();
        }

        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                if (board[i][j] !== 0) {
                    const x = padding + j * cellSize;
                    const y = padding + i * cellSize;
                    const radius = cellSize * 0.4;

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
                }
            }
        }
    },

    getMoveFromClick(canvas, x, y) {
        const padding = 30;
        const cellSize = (canvas.width - padding * 2) / (this.size - 1);
        const col = Math.round((x - padding) / cellSize);
        const row = Math.round((y - padding) / cellSize);
        return { row, col };
    }
};
