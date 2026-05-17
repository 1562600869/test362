const GameAI = {
    getMove(gameType, board, player) {
        switch (gameType) {
            case 'gomoku':
                return this.gomokuAI(board, player);
            case 'othello':
                return this.othelloMinimax(board, player);
            case 'checkers':
                return this.checkersAI(board, player);
            default:
                return null;
        }
    },

    gomokuAI(board, player) {
        const size = board.length;
        const opponent = 1 - player;
        let bestScore = -Infinity;
        let bestMoves = [];

        const candidates = [];
        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                if (board[i][j] === 0) {
                    let hasNeighbor = false;
                    for (let di = -2; di <= 2; di++) {
                        for (let dj = -2; dj <= 2; dj++) {
                            const ni = i + di, nj = j + dj;
                            if (ni >= 0 && ni < size && nj >= 0 && nj < size && board[ni][nj] !== 0) {
                                hasNeighbor = true;
                                break;
                            }
                        }
                        if (hasNeighbor) break;
                    }
                    if (hasNeighbor || (i === 7 && j === 7)) {
                        candidates.push([i, j]);
                    }
                }
            }
        }

        if (candidates.length === 0) {
            return { row: 7, col: 7 };
        }

        for (const [i, j] of candidates) {
            const attackScore = this.evaluatePosition(board, i, j, player);
            const defendScore = this.evaluatePosition(board, i, j, opponent);
            const score = attackScore * 1.1 + defendScore;
            if (score > bestScore) {
                bestScore = score;
                bestMoves = [[i, j]];
            } else if (score === bestScore) {
                bestMoves.push([i, j]);
            }
        }

        const move = bestMoves[Math.floor(Math.random() * bestMoves.length)];
        return { row: move[0], col: move[1] };
    },

    evaluatePosition(board, row, col, player) {
        const piece = player + 1;
        const size = board.length;
        let score = 0;
        const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];

        for (const [dr, dc] of directions) {
            let count = 1;
            let openEnds = 0;

            let r = row + dr, c = col + dc;
            while (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === piece) {
                count++;
                r += dr;
                c += dc;
            }
            if (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === 0) openEnds++;

            r = row - dr;
            c = col - dc;
            while (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === piece) {
                count++;
                r -= dr;
                c -= dc;
            }
            if (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === 0) openEnds++;

            score += this.getLineScore(count, openEnds);
        }

        return score;
    },

    getLineScore(count, openEnds) {
        if (count >= 5) return 100000;
        if (count === 4) {
            if (openEnds === 2) return 10000;
            if (openEnds === 1) return 1000;
        }
        if (count === 3) {
            if (openEnds === 2) return 1000;
            if (openEnds === 1) return 100;
        }
        if (count === 2) {
            if (openEnds === 2) return 100;
            if (openEnds === 1) return 10;
        }
        if (count === 1) {
            if (openEnds === 2) return 10;
            if (openEnds === 1) return 1;
        }
        return 0;
    },

    othelloMinimax(board, player) {
        const moves = Othello.getValidMoves(board, player);
        if (moves.length === 0) return null;

        let bestScore = -Infinity;
        let bestMove = moves[0];

        for (const move of moves) {
            const newBoard = board.map(row => [...row]);
            Othello.makeMove(newBoard, move[0], move[1], player);
            const score = this.minimax(newBoard, 2, -Infinity, Infinity, false, player);
            if (score > bestScore) {
                bestScore = score;
                bestMove = move;
            }
        }

        return { row: bestMove[0], col: bestMove[1] };
    },

    minimax(board, depth, alpha, beta, isMaximizing, originalPlayer) {
        if (depth === 0) {
            return this.evaluateOthello(board, originalPlayer);
        }

        const currentPlayer = isMaximizing ? originalPlayer : 1 - originalPlayer;
        const moves = Othello.getValidMoves(board, currentPlayer);

        if (moves.length === 0) {
            const opponentMoves = Othello.getValidMoves(board, 1 - currentPlayer);
            if (opponentMoves.length === 0) {
                let count1 = 0, count2 = 0;
                for (let i = 0; i < 8; i++) {
                    for (let j = 0; j < 8; j++) {
                        if (board[i][j] === 1) count1++;
                        else if (board[i][j] === 2) count2++;
                    }
                }
                const myCount = originalPlayer === 0 ? count1 : count2;
                const oppCount = originalPlayer === 0 ? count2 : count1;
                return myCount > oppCount ? 100000 : -100000;
            }
            return this.minimax(board, depth - 1, alpha, beta, !isMaximizing, originalPlayer);
        }

        if (isMaximizing) {
            let maxScore = -Infinity;
            for (const move of moves) {
                const newBoard = board.map(row => [...row]);
                Othello.makeMove(newBoard, move[0], move[1], currentPlayer);
                const score = this.minimax(newBoard, depth - 1, alpha, beta, false, originalPlayer);
                maxScore = Math.max(maxScore, score);
                alpha = Math.max(alpha, score);
                if (beta <= alpha) {
                    break;
                }
            }
            return maxScore;
        } else {
            let minScore = Infinity;
            for (const move of moves) {
                const newBoard = board.map(row => [...row]);
                Othello.makeMove(newBoard, move[0], move[1], currentPlayer);
                const score = this.minimax(newBoard, depth - 1, alpha, beta, true, originalPlayer);
                minScore = Math.min(minScore, score);
                beta = Math.min(beta, score);
                if (beta <= alpha) {
                    break;
                }
            }
            return minScore;
        }
    },

    evaluateOthello(board, player) {
        const opponent = 1 - player;
        let score = 0;

        const corners = [[0, 0], [0, 7], [7, 0], [7, 7]];
        for (const [r, c] of corners) {
            if (board[r][c] === player + 1) score += 100;
            else if (board[r][c] === opponent + 1) score -= 100;
        }

        const edges = [];
        for (let i = 1; i < 7; i++) {
            edges.push([0, i], [7, i], [i, 0], [i, 7]);
        }
        for (const [r, c] of edges) {
            if (board[r][c] === player + 1) score += 10;
            else if (board[r][c] === opponent + 1) score -= 10;
        }

        let count1 = 0, count2 = 0;
        for (let i = 0; i < 8; i++) {
            for (let j = 0; j < 8; j++) {
                if (board[i][j] === player + 1) count1++;
                else if (board[i][j] === opponent + 1) count2++;
            }
        }
        score += (count1 - count2) * 2;

        const myMoves = Othello.getValidMoves(board, player).length;
        const oppMoves = Othello.getValidMoves(board, opponent).length;
        score += (myMoves - oppMoves) * 5;

        return score;
    },

    checkersAI(board, player) {
        const moves = Checkers.getMoves(board, player);
        if (moves.length === 0) return null;

        let bestScore = -Infinity;
        let bestMove = moves[0];

        for (const move of moves) {
            let score = move.jumps.length * 50;
            const [fr, fc] = move.from;
            const [tr, tc] = move.to;

            if ((player === 0 && tr === 0) || (player === 1 && tr === 7)) {
                score += 100;
            }

            score += (player === 0 ? (7 - tr) : tr) * 2;

            if (score > bestScore) {
                bestScore = score;
                bestMove = move;
            }
        }

        return { move: bestMove };
    }
};
