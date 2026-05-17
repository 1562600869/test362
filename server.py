#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import http.server
import socketserver
import urllib.parse
import json
import os
import time
import threading
import random
import hashlib
from datetime import datetime

PORT = 8080
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, 'static')
DATA_DIR = os.path.join(BASE_DIR, 'data')

if not os.path.exists(DATA_DIR):
    os.makedirs(DATA_DIR)

USERS_FILE = os.path.join(DATA_DIR, 'users.json')
GAMES_FILE = os.path.join(DATA_DIR, 'games.json')

lock = threading.Lock()


def load_json(filepath, default):
    if not os.path.exists(filepath):
        return default
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            return json.load(f)
    except:
        return default


def save_json(filepath, data):
    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


users = load_json(USERS_FILE, {})
games = load_json(GAMES_FILE, {})
GAME_MOVES_FILE = os.path.join(DATA_DIR, 'game_moves.json')
game_moves = load_json(GAME_MOVES_FILE, {})

rooms = {}
long_poll_queue = {}


def generate_id():
    return hashlib.md5(str(time.time() + random.random()).encode()).hexdigest()[:8]


def get_elo_rank(elo):
    if elo >= 2500:
        return '王者', '👑'
    elif elo >= 2200:
        return '大师', '🏆'
    elif elo >= 2000:
        return '钻石', '💎'
    elif elo >= 1800:
        return '铂金', '🥇'
    elif elo >= 1600:
        return '黄金', '🥈'
    elif elo >= 1400:
        return '白银', '🥉'
    else:
        return '青铜', '⚫'


def calculate_elo(rating_a, rating_b, winner):
    k = 32
    expected_a = 1 / (1 + 10 ** ((rating_b - rating_a) / 400))
    expected_b = 1 / (1 + 10 ** ((rating_a - rating_b) / 400))
    if winner == 'a':
        score_a, score_b = 1, 0
    elif winner == 'b':
        score_a, score_b = 0, 1
    else:
        score_a, score_b = 0.5, 0.5
    new_a = rating_a + k * (score_a - expected_a)
    new_b = rating_b + k * (score_b - expected_b)
    return round(new_a), round(new_b)


class RequestHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        params = urllib.parse.parse_qs(parsed.query)

        if path == '/':
            self.serve_file('index.html')
        elif path.startswith('/static/'):
            self.serve_file(path[1:])
        elif path == '/api/user':
            self.handle_get_user(params)
        elif path == '/api/rooms':
            self.handle_list_rooms()
        elif path == '/api/room':
            self.handle_get_room(params)
        elif path == '/api/poll':
            self.handle_poll(params)
        elif path == '/api/games':
            self.handle_list_games(params)
        elif path == '/api/game':
            self.handle_get_game(params)
        elif path == '/api/leaderboard':
            self.handle_leaderboard()
        else:
            self.send_error(404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        data = json.loads(body) if body else {}

        if path == '/api/user':
            self.handle_create_user(data)
        elif path == '/api/room/create':
            self.handle_create_room(data)
        elif path == '/api/room/join':
            self.handle_join_room(data)
        elif path == '/api/room/leave':
            self.handle_leave_room(data)
        elif path == '/api/move':
            self.handle_move(data)
        elif path == '/api/room/close':
            self.handle_close_room(data)
        elif path == '/api/watch':
            self.handle_watch(data)
        else:
            self.send_error(404)

    def serve_file(self, filepath):
        full_path = os.path.join(BASE_DIR, filepath)
        if not os.path.exists(full_path):
            self.send_error(404)
            return
        with open(full_path, 'rb') as f:
            content = f.read()
        ext = os.path.splitext(filepath)[1]
        mime = {
            '.html': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'application/javascript; charset=utf-8',
            '.json': 'application/json; charset=utf-8',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.gif': 'image/gif',
        }.get(ext, 'application/octet-stream')
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', len(content))
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        self.wfile.write(content)

    def json_response(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', len(body))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(body)

    def handle_create_user(self, data):
        username = data.get('username', '').strip()
        if not username or len(username) > 20:
            self.json_response({'error': '用户名无效'}, 400)
            return
        with lock:
            for uid, u in users.items():
                if u['username'] == username:
                    rank, icon = get_elo_rank(u['elo'])
                    self.json_response({
                        'id': uid,
                        'username': username,
                        'elo': u['elo'],
                        'rank': rank,
                        'icon': icon,
                        'wins': u.get('wins', 0),
                        'losses': u.get('losses', 0),
                        'draws': u.get('draws', 0)
                    })
                    return
            uid = generate_id()
            users[uid] = {
                'username': username,
                'elo': 1200,
                'wins': 0,
                'losses': 0,
                'draws': 0,
                'created_at': time.time()
            }
            save_json(USERS_FILE, users)
            rank, icon = get_elo_rank(1200)
            self.json_response({
                'id': uid,
                'username': username,
                'elo': 1200,
                'rank': rank,
                'icon': icon,
                'wins': 0,
                'losses': 0,
                'draws': 0
            })

    def handle_get_user(self, params):
        user_id = params.get('id', [None])[0]
        if not user_id or user_id not in users:
            self.json_response({'error': '用户不存在'}, 404)
            return
        u = users[user_id]
        rank, icon = get_elo_rank(u['elo'])
        self.json_response({
            'id': user_id,
            'username': u['username'],
            'elo': u['elo'],
            'rank': rank,
            'icon': icon,
            'wins': u.get('wins', 0),
            'losses': u.get('losses', 0),
            'draws': u.get('draws', 0)
        })

    def handle_create_room(self, data):
        user_id = data.get('user_id')
        game_type = data.get('game_type', 'gomoku')
        mode = data.get('mode', 'online')
        if not user_id or user_id not in users:
            self.json_response({'error': '用户不存在'}, 400)
            return
        with lock:
            room_id = generate_id()
            rooms[room_id] = {
                'id': room_id,
                'game_type': game_type,
                'mode': mode,
                'players': [user_id],
                'player_names': [users[user_id]['username']],
                'spectators': [],
                'board': None,
                'current_player': 0,
                'moves': [],
                'status': 'waiting',
                'winner': None,
                'created_at': time.time(),
                'last_move_at': time.time()
            }
            if mode == 'ai':
                rooms[room_id]['players'].append('ai')
                rooms[room_id]['player_names'].append('AI')
                rooms[room_id]['status'] = 'playing'
            self.broadcast_room_update(room_id)
            self.json_response({'room_id': room_id})

    def handle_join_room(self, data):
        room_id = data.get('room_id')
        user_id = data.get('user_id')
        if room_id not in rooms:
            self.json_response({'error': '房间不存在'}, 404)
            return
        if not user_id or user_id not in users:
            self.json_response({'error': '用户不存在'}, 400)
            return
        with lock:
            room = rooms[room_id]
            if room['status'] != 'waiting':
                self.json_response({'error': '房间已满或游戏已开始'}, 400)
                return
            if user_id in room['players']:
                self.json_response({'error': '你已在房间中'}, 400)
                return
            if len(room['players']) >= 2:
                self.json_response({'error': '房间已满'}, 400)
                return
            room['players'].append(user_id)
            room['player_names'].append(users[user_id]['username'])
            room['status'] = 'playing'
            self.broadcast_room_update(room_id)
            self.json_response({'success': True, 'player_index': 1})

    def handle_leave_room(self, data):
        room_id = data.get('room_id')
        user_id = data.get('user_id')
        if room_id not in rooms:
            self.json_response({'error': '房间不存在'}, 404)
            return
        with lock:
            room = rooms[room_id]
            if user_id in room['players']:
                if room['status'] == 'playing':
                    other_idx = 1 if room['players'].index(user_id) == 0 else 0
                    other_id = room['players'][other_idx]
                    if other_id != 'ai' and other_id in users:
                        self.finish_game(room, winner=other_idx)
                    else:
                        del rooms[room_id]
                else:
                    del rooms[room_id]
            elif user_id in room['spectators']:
                room['spectators'].remove(user_id)
            self.broadcast_room_update(room_id)
            self.json_response({'success': True})

    def handle_close_room(self, data):
        room_id = data.get('room_id')
        if room_id in rooms:
            with lock:
                del rooms[room_id]
            self.broadcast_room_update(room_id, closed=True)
        self.json_response({'success': True})

    def handle_watch(self, data):
        room_id = data.get('room_id')
        user_id = data.get('user_id', 'spectator_' + generate_id())
        if room_id not in rooms:
            self.json_response({'error': '房间不存在'}, 404)
            return
        with lock:
            room = rooms[room_id]
            if user_id not in room['spectators']:
                room['spectators'].append(user_id)
            self.json_response({'success': True, 'spectator_id': user_id})

    def handle_list_rooms(self):
        result = []
        for rid, room in rooms.items():
            if room['mode'] == 'online' and room['status'] in ['waiting', 'playing']:
                result.append({
                    'id': rid,
                    'game_type': room['game_type'],
                    'players': room['player_names'],
                    'status': room['status'],
                    'spectator_count': len(room['spectators'])
                })
        self.json_response({'rooms': result})

    def handle_get_room(self, params):
        room_id = params.get('id', [None])[0]
        if room_id not in rooms:
            self.json_response({'error': '房间不存在'}, 404)
            return
        room = rooms[room_id]
        self.json_response({
            'id': room['id'],
            'game_type': room['game_type'],
            'mode': room['mode'],
            'players': room['player_names'],
            'player_ids': room['players'],
            'board': room['board'],
            'current_player': room['current_player'],
            'moves': room['moves'],
            'status': room['status'],
            'winner': room['winner'],
            'spectator_count': len(room['spectators'])
        })

    def handle_move(self, data):
        room_id = data.get('room_id')
        user_id = data.get('user_id')
        move = data.get('move')
        if room_id not in rooms:
            self.json_response({'error': '房间不存在'}, 404)
            return
        with lock:
            room = rooms[room_id]
            if room['status'] != 'playing':
                self.json_response({'error': '游戏未进行中'}, 400)
                return
            player_idx = None
            for i, p in enumerate(room['players']):
                if p == user_id:
                    player_idx = i
                    break
            if player_idx is None:
                self.json_response({'error': '你不是房间玩家'}, 400)
                return
            if player_idx != room['current_player']:
                self.json_response({'error': '还没轮到你'}, 400)
                return
            move_num = len(room['moves']) + 1
            room['moves'].append({
                'player': player_idx,
                'move': move,
                'timestamp': time.time()
            })
            room['board'] = data.get('board', room['board'])
            room['winner'] = data.get('winner', room['winner'])
            room['last_move_at'] = time.time()
            if room.get('game_id') is None:
                room['game_id'] = generate_id()
                p0, p1 = room['players']
                games[room['game_id']] = {
                    'id': room['game_id'],
                    'game_type': room['game_type'],
                    'mode': room['mode'],
                    'players': [
                        {'id': p0, 'name': room['player_names'][0]},
                        {'id': p1, 'name': room['player_names'][1]}
                    ],
                    'winner': None,
                    'created_at': room['created_at'],
                    'finished_at': None
                }
                save_json(GAMES_FILE, games)
            move_id = generate_id()
            game_moves[move_id] = {
                'id': move_id,
                'game_id': room['game_id'],
                'move_num': move_num,
                'row': move.get('row'),
                'col': move.get('col'),
                'checker_move': move.get('checkerMove'),
                'player': player_idx,
                'created_at': time.time()
            }
            save_json(GAME_MOVES_FILE, game_moves)
            if room['winner'] is not None:
                self.finish_game(room, room['winner'])
            else:
                room['current_player'] = 1 - room['current_player']
            self.broadcast_room_update(room_id)
            self.json_response({'success': True})

    def finish_game(self, room, winner):
        room['status'] = 'finished'
        game_id = room.get('game_id') or generate_id()
        p0, p1 = room['players']
        if game_id not in games:
            games[game_id] = {
                'id': game_id,
                'game_type': room['game_type'],
                'mode': room['mode'],
                'players': [
                    {'id': p0, 'name': room['player_names'][0]},
                    {'id': p1, 'name': room['player_names'][1]}
                ],
                'created_at': room['created_at']
            }
        games[game_id]['winner'] = winner
        games[game_id]['finished_at'] = time.time()
        with lock:
            save_json(GAMES_FILE, games)
            if winner is not None and winner != 'draw':
                loser = 1 - winner
                wid, lid = room['players'][winner], room['players'][loser]
                if wid != 'ai' and lid != 'ai' and wid in users and lid in users:
                    new_we, new_le = calculate_elo(users[wid]['elo'], users[lid]['elo'], 'a')
                    users[wid]['elo'] = new_we
                    users[wid]['wins'] = users[wid].get('wins', 0) + 1
                    users[lid]['elo'] = new_le
                    users[lid]['losses'] = users[lid].get('losses', 0) + 1
                    save_json(USERS_FILE, users)
            elif winner == 'draw':
                if p0 != 'ai' and p1 != 'ai' and p0 in users and p1 in users:
                    new_e0, new_e1 = calculate_elo(users[p0]['elo'], users[p1]['elo'], 'draw')
                    users[p0]['elo'] = new_e0
                    users[p0]['draws'] = users[p0].get('draws', 0) + 1
                    users[p1]['elo'] = new_e1
                    users[p1]['draws'] = users[p1].get('draws', 0) + 1
                    save_json(USERS_FILE, users)

    def handle_poll(self, params):
        room_id = params.get('room_id', [None])[0]
        last_move = float(params.get('last_move', [0])[0])
        if room_id not in rooms:
            self.json_response({'error': '房间不存在'}, 404)
            return
        room = rooms[room_id]
        if room['last_move_at'] > last_move or room['status'] in ['waiting', 'finished'] or last_move == 0:
            self.json_response({
                'board': room['board'],
                'current_player': room['current_player'],
                'moves': room['moves'],
                'status': room['status'],
                'winner': room['winner'],
                'last_move_at': room['last_move_at'],
                'spectator_count': len(room['spectators'])
            })
        else:
            queue_key = f"{room_id}_{last_move}_{time.time()}"
            long_poll_queue[queue_key] = self
            self.timeout = time.time() + 25

    def broadcast_room_update(self, room_id, closed=False):
        for key in list(long_poll_queue.keys()):
            if key.startswith(room_id + '_'):
                handler = long_poll_queue.pop(key, None)
                if handler:
                    try:
                        if closed:
                            handler.json_response({'status': 'closed'})
                        else:
                            room = rooms[room_id]
                            handler.json_response({
                                'board': room['board'],
                                'current_player': room['current_player'],
                                'moves': room['moves'],
                                'status': room['status'],
                                'winner': room['winner'],
                                'last_move_at': room['last_move_at'],
                                'spectator_count': len(room['spectators'])
                            })
                    except:
                        pass

    def handle_list_games(self, params):
        user_id = params.get('user_id', [None])[0]
        result = []
        for gid, g in games.items():
            if user_id and user_id not in [p['id'] for p in g['players']]:
                continue
            result.append({
                'id': gid,
                'game_type': g['game_type'],
                'players': [p['name'] for p in g['players']],
                'winner': g['winner'],
                'created_at': g['created_at']
            })
        result.sort(key=lambda x: x['created_at'], reverse=True)
        self.json_response({'games': result[:50]})

    def handle_get_game(self, params):
        game_id = params.get('id', [None])[0]
        if game_id not in games:
            self.json_response({'error': '对局不存在'}, 404)
            return
        game_data = dict(games[game_id])
        moves_list = []
        for mid, m in game_moves.items():
            if m['game_id'] == game_id:
                moves_list.append(m)
        moves_list.sort(key=lambda x: x['move_num'])
        game_data['moves'] = [
            {
                'player': m['player'],
                'move': {
                    'row': m['row'],
                    'col': m['col'],
                    'checkerMove': m.get('checker_move')
                },
                'timestamp': m['created_at']
            }
            for m in moves_list
        ]
        self.json_response(game_data)

    def handle_leaderboard(self):
        user_list = []
        for uid, u in users.items():
            total = u.get('wins', 0) + u.get('losses', 0) + u.get('draws', 0)
            win_rate = (u.get('wins', 0) / total * 100) if total > 0 else 0
            rank, icon = get_elo_rank(u['elo'])
            user_list.append({
                'id': uid,
                'username': u['username'],
                'elo': u['elo'],
                'rank': rank,
                'icon': icon,
                'wins': u.get('wins', 0),
                'losses': u.get('losses', 0),
                'draws': u.get('draws', 0),
                'win_rate': round(win_rate, 1)
            })
        user_list.sort(key=lambda x: (-x['elo'], -x['win_rate']))
        self.json_response({'players': user_list[:20]})

    def log_message(self, format, *args):
        pass


def cleanup_thread():
    while True:
        time.sleep(30)
        now = time.time()
        with lock:
            for rid in list(rooms.keys()):
                room = rooms[rid]
                if room['status'] == 'waiting' and now - room['created_at'] > 3600:
                    del rooms[rid]
                elif room['status'] == 'finished' and now - room['last_move_at'] > 300:
                    del rooms[rid]
        for key in list(long_poll_queue.keys()):
            handler = long_poll_queue[key]
            if now > getattr(handler, 'timeout', now):
                long_poll_queue.pop(key, None)
                try:
                    handler.json_response({'timeout': True})
                except:
                    pass


def main():
    print(f"🎮 棋盘游戏平台启动中...")
    print(f"📁 数据目录: {DATA_DIR}")
    threading.Thread(target=cleanup_thread, daemon=True).start()
    with socketserver.ThreadingTCPServer(("", PORT), RequestHandler) as httpd:
        print(f"✅ 服务器已启动: http://localhost:{PORT}")
        print(f"👥 注册用户数: {len(users)}")
        print(f"📜 历史对局数: {len(games)}")
        print(f"🎯 棋步记录数: {len(game_moves)}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n🛑 服务器已停止")


if __name__ == '__main__':
    main()
