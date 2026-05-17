const Checkers = {
    name: '跳棋',
    size: 8,
    pieceSymbols: ['🔴', '🔵'],

    createBoard() {
        const board = [];
        for (let i = 0; i < this.size; i++) {
            board.push(new Array(this.size).fill(0));
        }
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < this.size; j++) {
                if ((i + j) % 2 === 1) {
                    board[i][j] = 2;
                }
            }
        }
        for (let i = 5; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if ((i + j) % 2 === 1) {
                    board[i][j] = 1;
                }
            }
        }
        return board;
    },

    getMoves(board, player) {
        const piece = player + 1;
        const king = piece + 2;
        const allJumps = [];
        const regulars = [];
        const directions = player === 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
        const kingDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

        for (let i = 0; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if (board[i][j] === piece || board[i][j] === king) {
                    const isKing = board[i][j] === king;
                    const dirs = isKing ? kingDirs : directions;

                    const jumps = this.findAllJumps(board, i, j, player, isKing);
                    if (jumps.length > 0) {
                        allJumps.push(...jumps);
                    }

                    if (allJumps.length === 0) {
                        for (const [dr, dc] of dirs) {
                            let r = i + dr, c = j + dc;
                            if (r >= 0 && r < this.size && c >= 0 && c < this.size && board[r][c] === 0) {
                                regulars.push({ from: [i, j], to: [r, c], jumps: [] });
                            }
                        }
                    }
                }
            }
        }

        return allJumps.length > 0 ? allJumps : regulars;
    },

    findAllJumps(board, startR, startC, player, isKing) {
        const result = [];
        const piece = player + 1;
        const opponent = 2 - player;
        const oppPiece = opponent + 1;
        const oppKing = opponent + 3;
        const kingDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
        const normalDirs = player === 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
        const dirs = isKing ? kingDirs : normalDirs;

        const visited = new Set();

        const dfs = (r, c, currentJumps, capturedPieces, tempBoard) => {
            let foundMoreJumps = false;
            const key = `${r},${c}`;
            if (visited.has(key + '_' + capturedPieces.size)) return;
            visited.add(key + '_' + capturedPieces.size);

            for (const [dr, dc] of dirs) {
                const midR = r + dr, midC = c + dc;
                const toR = r + dr * 2, toC = c + dc * 2;
                const midKey = `${midR},${midC}`;

                if (midR >= 0 && midR < this.size && midC >= 0 && midC < this.size &&
                    toR >= 0 && toR < this.size && toC >= 0 && toC < this.size &&
                    (tempBoard[midR][midC] === oppPiece || tempBoard[midR][midC] === oppKing) &&
                    tempBoard[toR][toC] === 0 &&
                    !capturedPieces.has(midKey)) {

                    foundMoreJumps = true;
                    const newTempBoard = tempBoard.map(row => [...row]);
                    newTempBoard[r][c] = 0;
                    newTempBoard[midR][midC] = 0;
                    const newCaptured = new Set(capturedPieces);
                    newCaptured.add(midKey);

                    const newJumps = [...currentJumps, [midR, midC]];

                    const promoted = (isKing || (player === 0 && toR === 0) || (player === 1 && toR === this.size - 1));
                    newTempBoard[toR][toC] = promoted ? piece + 2 : piece;

                    if (promoted && !isKing) {
                        result.push({ from: [startR, startC], to: [toR, toC], jumps: newJumps });
                    } else {
                        dfs(toR, toC, newJumps, newCaptured, newTempBoard);
                    }
                }
            }

            if (!foundMoreJumps && currentJumps.length > 0) {
                result.push({ from: [startR, startC], to: [r, c], jumps: currentJumps });
            }
        };

        const initialBoard = board.map(row => [...row]);
        dfs(startR, startC, [], new Set(), initialBoard);

        if (result.length > 0) {
            const maxJumps = Math.max(...result.map(m => m.jumps.length));
            return result.filter(m => m.jumps.length === maxJumps);
        }

        return result;
    },

    isValidMove(board, row, col, player) {
        return false;
    },

    makeMove(board, move, player) {
        const { from, to, jumps } = move;
        const piece = player + 1;
        board[to[0]][to[1]] = board[from[0]][from[1]];
        board[from[0]][from[1]] = 0;
        for (const [r, c] of jumps) {
            board[r][c] = 0;
        }
        if ((player === 0 && to[0] === 0) || (player === 1 && to[0] === this.size - 1)) {
            board[to[0]][to[1]] = piece + 2;
        }
        return true;
    },

    checkWin(board, lastRow, lastCol, player) {
        let count1 = 0, count2 = 0;
        for (let i = 0; i < this.size; i++) {
            for (let j = 0; j < this.size; j++) {
                if (board[i][j] === 1 || board[i][j] === 3) count1++;
                if (board[i][j] === 2 || board[i][j] === 4) count2++;
            }
        }
        if (count1 === 0) return 1;
        if (count2 === 0) return 0;
        const moves0 = this.getMoves(board, 0);
        const moves1 = this.getMoves(board, 1);
        if (moves0.length === 0 && moves1.length === 0) return 'draw';
        if (moves0.length === 0) return 1;
        if (moves1.length === 0) return 0;
        return null;
    },

    isBoardFull(board) {
        return false;
    },

    draw(ctx, canvas, board, lastMove, selectedPiece, validMoves) {
        const size = this.size;
        const padding = 20;
        const cellSize = (canvas.width - padding * 2) / size;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                const x = padding + j * cellSize;
                const y = padding + i * cellSize;
                ctx.fillStyle = (i + j) % 2 === 0 ? '#F5DEB3' : '#8B4513';
                ctx.fillRect(x, y, cellSize, cellSize);

                if (selectedPiece && selectedPiece[0] === i && selectedPiece[1] === j) {
                    ctx.strokeStyle = '#FFD700';
                    ctx.lineWidth = 3;
                    ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
                }

                if (validMoves) {
                    for (const move of validMoves) {
                        if (move.to[0] === i && move.to[1] === j) {
                            ctx.fillStyle = 'rgba(0, 255, 0, 0.4)';
                            ctx.beginPath();
                            ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.3, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                }
            }
        }

        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                if (board[i][j] !== 0) {
                    const x = padding + j * cellSize + cellSize / 2;
                    const y = padding + i * cellSize + cellSize / 2;
                    const radius = cellSize * 0.38;
                    const isKing = board[i][j] >= 3;
                    const isRed = board[i][j] === 1 || board[i][j] === 3;

                    ctx.fillStyle = 'rgba(0,0,0,0.3)';
                    ctx.beginPath();
                    ctx.arc(x + 2, y + 2, radius, 0, Math.PI * 2);
                    ctx.fill();

                    if (isRed) {
                        const gradient = ctx.createRadialGradient(x - 5, y - 5, 0, x, y, radius);
                        gradient.addColorStop(0, '#ff6b6b');
                        gradient.addColorStop(1, '#c92a2a');
                        ctx.fillStyle = gradient;
                    } else {
                        const gradient = ctx.createRadialGradient(x - 5, y - 5, 0, x, y, radius);
                        gradient.addColorStop(0, '#74c0fc');
                        gradient.addColorStop(1, '#1971c2');
                        ctx.fillStyle = gradient;
                    }
                    ctx.beginPath();
                    ctx.arc(x, y, radius, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = isRed ? '#a61e1e' : '#1864ab';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    if (isKing) {
                        ctx.fillStyle = '#FFD700';
                        ctx.font = `${cellSize * 0.4}px Arial`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText('♛', x, y);
                    }

                    if (lastMove && lastMove.to && lastMove.to[0] === i && lastMove.to[1] === j) {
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
        const padding = 20;
        const cellSize = (canvas.width - padding * 2) / this.size;
        const col = Math.floor((x - padding) / cellSize);
        const row = Math.floor((y - padding) / cellSize);
        return { row, col };
    }
};
